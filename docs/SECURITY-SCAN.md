# 보안 스캔 안내

## 민감한 변경에 해당하는 파일 (예)
- 로그인·권한·관리자: src/contexts/AuthContext.jsx, src/components/ProtectedRoute.jsx, src/invites.js, functions/index.js
- Firestore 규칙: firestore.rules
- 학생 개인정보: src/studentAccounts.js, src/deleteStudents.js, src/infoSurvey.js, src/counsel.js, src/attendance.js, src/relations.js
- 외부 연동: src/neisCore.js, scripts/neis-sync.mjs, .github/workflows/, .env.*

## 스캔하는 방법
- 스캐너는 커밋된 변경만 읽으므로, 먼저 로컬에 커밋하고(푸시하지 않음) 그 커밋을 스캔한다.
- 높음·중간 문제가 나오면 그 커밋을 되돌리고 알린다. 문제가 없을 때만 푸시한다.
- 문서·주석·오타만 바뀐 변경은 스캔하지 않는다.
