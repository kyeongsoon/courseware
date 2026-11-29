import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Utensils } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrentClass } from '../contexts/ClassContext';
import { useCopySchoolToClasses, useMeals, useSchoolSettings } from '../neis';
import { addDays, kstToday, parts, weekday } from '../scheduleCore';

const DAY = ['일', '월', '화', '수', '목', '금', '토'];
const label = (date, today) => {
  const [, m, d] = parts(date);
  const rel = date === today ? '오늘' : date === addDays(today, 1) ? '내일' : date === addDays(today, -1) ? '어제' : '';
  return `${m}월 ${d}일 (${DAY[weekday(date)]})${rel ? ` · ${rel}` : ''}`;
};

// 홈: 오늘 급식 (나이스). 교사는 학교 설정, 학생은 반 문서에 복사된 학교 정보로 불러옴
export default function MealCard() {
  const { isTeacher } = useAuth();
  const { classId, classes } = useCurrentClass();
  const settings = useSchoolSettings(isTeacher);
  useCopySchoolToClasses(isTeacher ? settings : null, classes);
  const school = isTeacher ? settings : classes.find((c) => c.id === classId)?.school;

  const today = kstToday();
  const [date, setDate] = useState(today);
  const { loading, meals, error } = useMeals(school, date);
  const [showAllergy, setShowAllergy] = useState(false);

  if (isTeacher && settings === undefined) return null;

  let body;
  if (!school?.schoolCode) {
    body = isTeacher
      ? <p className="muted small"><Link to="/teacher/school">학교 설정</Link>에서 학교를 고르면 급식이 보여요.</p>
      : <p className="muted small">선생님이 학교를 정하면 급식이 보여요.</p>;
  } else if (loading) body = <p className="muted small">불러오는 중…</p>;
  else if (error) body = <p className="error small">{error}</p>;
  else if (!meals.length) body = <p className="muted small">{weekday(date) === 0 || weekday(date) === 6 ? '주말에는 급식이 없어요.' : '이 날은 급식 정보가 없어요.'}</p>;
  else {
    body = meals.map((m) => (
      <div key={m.kind} className="meal">
        {meals.length > 1 && <div className="meal-kind">{m.kind}</div>}
        <ul className="meal-list">
          {m.dishes.map((d, i) => (
            <li key={i}>{d.name}{showAllergy && d.allergy && <span className="muted small"> ({d.allergy})</span>}</li>
          ))}
        </ul>
        {m.kcal && <div className="muted small">{m.kcal}</div>}
      </div>
    ));
  }

  const hasAllergy = meals.some((m) => m.dishes.some((d) => d.allergy));
  return (
    <section className="panel">
      <div className="panel-head">
        <h2><Utensils size={18} className="h-icon" /> 급식</h2>
        {school?.schoolCode && (
          <span className="meal-nav">
            <button type="button" className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="전날"><ChevronLeft size={16} /></button>
            <button type="button" className="link-btn small" onClick={() => setDate(today)} disabled={date === today}>{label(date, today)}</button>
            <button type="button" className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="다음 날"><ChevronRight size={16} /></button>
          </span>
        )}
      </div>
      {body}
      {hasAllergy && (
        <label className="meal-allergy muted small">
          <input type="checkbox" checked={showAllergy} onChange={(e) => setShowAllergy(e.target.checked)} /> 알레르기 번호 보기
        </label>
      )}
    </section>
  );
}
