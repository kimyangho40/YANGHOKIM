import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import buildInfo from './buildInfo.json';
import reportWebVitals from './reportWebVitals';

// 배포 버전 배지 — 기기에 뜬 빌드가 최신인지 대시보드 없이 확인용
function BuildBadge() {
  return (
    <div
      title={"빌드: " + buildInfo.commit + (buildInfo.builtAt ? " · " + buildInfo.builtAt : "")}
      style={{
        position: 'fixed', bottom: 3, right: 5, zIndex: 99999, pointerEvents: 'none',
        fontSize: 9, lineHeight: 1.4, fontFamily: 'monospace', color: '#B0AEA8',
        background: 'rgba(255,255,255,0.55)', padding: '1px 5px', borderRadius: 4,
      }}
    >
      v{buildInfo.commit}{buildInfo.builtAt ? ' · ' + buildInfo.builtAt : ''}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
// 🧪 개발 서버 전용 미리보기 — /?preview=pipeline-list 로 열면 로그인·DB 없이 가짜 데이터로 리스트형 화면만 그린다.
//    배포본(production)에서는 이 분기 자체가 빌드에서 빠진다(process.env.NODE_ENV 가 상수로 치환됨).
var previewEl = null;
if (process.env.NODE_ENV === 'development' && new URLSearchParams(window.location.search).get('preview') === 'pipeline-list') {
  const PipelineListView = require('./pages/PipelineListView').default;
  const S = require('./pages/pipelineListSample');
  previewEl = <PipelineListView data={{ companies: S.SAMPLE_COMPANIES, cases: S.SAMPLE_CASES, logs: S.SAMPLE_LOGS }} today="2026-12-24" myName="양호" keepOrder initialOpenIds={["c1", "c2"]} />;
}
root.render(
  <React.StrictMode>
    {previewEl || <App />}
    <BuildBadge />
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
