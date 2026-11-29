import { useEffect, useState } from 'react';
import {
  addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { auth, db } from './firebase';

/**
 * 앱 오류·건의사항 (사이트 관리자에게)
 * feedback/{id}  { uid, name, role, kind: 'bug'|'idea'|'etc', title, body, where, device, imageCount,
 *                  status: 'new'|'doing'|'done', reply, createdAt, updatedAt }
 * feedback/{id}/images/{0|1|2}  { index, data: 'data:image/webp;base64,…' }
 *   이미지는 Storage 대신(무료 요금제) 휴대폰에서 줄인 그림을 문서에 저장 (한 장 0.7MB까지)
 * 쓴 사람은 자기 글과 답변을, 관리자(users.admin)는 모든 글을 봄
 */
export const KINDS = { bug: '오류 신고', idea: '건의', etc: '기타' };
export const STATUS = { new: '접수', doing: '확인 중', done: '처리 완료' };
export const MAX_IMAGES = 3;

// 그림을 가로·세로 최대 1280px, WebP(안 되면 JPEG)로 줄여 0.7MB 아래로
export async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error('그림을 읽지 못했어요.'));
      i.src = url;
    });
    let max = 1280;
    for (let q = 0.82; ; q -= 0.12) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let data = c.toDataURL('image/webp', q);
      if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/jpeg', q);
      if (data.length <= 700000) return data;
      if (q < 0.4) { max = Math.round(max * 0.75); q = 0.94; }
      if (max < 400) throw new Error('그림이 너무 커요.');
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

const shortDevice = () => {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : '기타';
  const br = /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '기타';
  const app = window.matchMedia?.('(display-mode: standalone)').matches ? ' · 앱' : '';
  return `${os} · ${br}${app} · ${window.innerWidth}×${window.innerHeight}`.slice(0, 100);
};

export async function sendFeedback({ profile, kind, title, body, where: place, images }) {
  const ref = await addDoc(collection(db, 'feedback'), {
    uid: auth.currentUser.uid, name: profile?.displayName ?? '', role: profile?.role ?? 'student',
    kind, title: title.trim().slice(0, 80), body: body.trim().slice(0, 3000), where: (place ?? '').trim().slice(0, 100),
    device: shortDevice(), imageCount: images.length, status: 'new', reply: '', createdAt: serverTimestamp(),
  });
  for (const [i, data] of images.entries()) await setDoc(doc(db, 'feedback', ref.id, 'images', String(i)), { index: i, data });
  return ref.id;
}

// 관리자: 전체 / 그 외: 내가 쓴 것
export function useFeedback({ admin, uid }) {
  const [list, setList] = useState(undefined);
  useEffect(() => {
    if (!uid) return setList([]);
    const q = admin ? query(collection(db, 'feedback')) : query(collection(db, 'feedback'), where('uid', '==', uid));
    return onSnapshot(q, (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))), () => setList([]));
  }, [admin, uid]);
  return list;
}

export function useImages(id, count) {
  const [imgs, setImgs] = useState([]);
  useEffect(() => {
    if (!id || !count) return setImgs([]);
    return onSnapshot(query(collection(db, 'feedback', id, 'images'), orderBy('index')), (s) => setImgs(s.docs.map((d) => d.data().data)), () => setImgs([]));
  }, [id, count]);
  return imgs;
}

export const answerFeedback = (id, { status, reply }) => updateDoc(doc(db, 'feedback', id), { status, reply: reply.trim().slice(0, 2000), updatedAt: serverTimestamp() });

export async function deleteFeedback(id) {
  const imgs = await getDocs(collection(db, 'feedback', id, 'images'));
  await Promise.all(imgs.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'feedback', id));
}
