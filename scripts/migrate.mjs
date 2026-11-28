// 한 교사용 → 여러 교사용 자료 이전 (몇 번 실행해도 안전, 배포할 때마다 GitHub Actions 가 실행)
// 1) 초대 코드 없이 있던 교사(처음 사이트를 만든 교사)를 관리자(admin)로
// 2) 그런 교사가 한 명뿐이면: 주인이 비어 있는 자료를 그 교사 것으로
//    - 학생 users.createdBy, 반 classes.teacherUid, 단원·차시 teacherUid
//    - settings/school → schoolSettings/{교사}, settings/neisSync → neisSync/{교사}
// 실행: GOOGLE_APPLICATION_CREDENTIALS=키.json FIREBASE_PROJECT=courseware-acba8 node scripts/migrate.mjs
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.FIREBASE_PROJECT || process.env.GCLOUD_PROJECT;
initializeApp(projectId ? { projectId } : undefined);
const db = getFirestore();
const log = (...a) => console.log(...a);

async function fill(collection, field, owner, extra = () => true) {
  const snap = await db.collection(collection).get();
  let n = 0;
  for (const d of snap.docs) {
    if (!d.get(field) && extra(d)) {
      await d.ref.update({ [field]: owner });
      n++;
    }
  }
  if (n) log(`${collection}.${field}: ${n}개 채움`);
}

async function main() {
  const teachers = (await db.collection('users').where('role', '==', 'teacher').get()).docs;
  const originals = teachers.filter((t) => !t.get('inviteCode'));
  for (const t of originals) {
    if (t.get('admin') !== true) {
      await t.ref.update({ admin: true });
      log(`관리자로 지정: ${t.get('displayName') || t.id}`);
    }
  }
  if (originals.length !== 1) {
    log(`처음부터 있던 교사가 ${originals.length}명이라 주인 없는 자료 이전은 건너뜀`);
    return;
  }
  const owner = originals[0].id;
  await fill('users', 'createdBy', owner, (d) => d.get('role') === 'student');
  await fill('classes', 'teacherUid', owner);
  await fill('units', 'teacherUid', owner);
  await fill('lessons', 'teacherUid', owner);
  for (const [from, to] of [['settings/school', `schoolSettings/${owner}`], ['settings/neisSync', `neisSync/${owner}`]]) {
    const old = await db.doc(from).get();
    if (!old.exists) continue;
    const target = db.doc(to);
    if (!(await target.get()).exists) await target.set(old.data());
    await old.ref.delete();
    log(`${from} → ${to} 이전`);
  }
  log('이전 확인 끝');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
