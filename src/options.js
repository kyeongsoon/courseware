import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useOwnerUid } from './brand';

/**
 * 골라 쓰는 기능 (선생님마다, 처음엔 모두 꺼짐)
 * options/{교사 uid} { duties: true|false (1인 1역), updatedAt }
 * 켠 기능만 그 선생님과 그 반 학생의 메뉴·홈에 보임
 */
export const OPTIONAL = {
  duties: {
    label: '1인 1역',
    desc: '학급 역할을 한 명씩 나눠 맡기고 돌아가며 바꾸기, 학생이 "오늘 했어요" 체크. 쓰지 않는 반은 꺼 두면 메뉴에서 사라져요. (청소 당번은 늘 켜져 있어요)',
  },
};

// 불러오는 중엔 undefined, 그다음엔 { duties: bool, … }
export function useOptions() {
  const owner = useOwnerUid();
  const [opts, setOpts] = useState(undefined);
  useEffect(() => {
    if (!owner) return setOpts({});
    setOpts(undefined);
    return onSnapshot(doc(db, 'options', owner), (s) => setOpts(s.data() ?? {}), () => setOpts({}));
  }, [owner]);
  return opts;
}

export const setOption = (uid, key, on) => setDoc(doc(db, 'options', uid), { [key]: !!on, updatedAt: serverTimestamp() }, { merge: true });
