# web-plotter

웹에서 함수 그래프를 그리는 간단한 플로터입니다.

## 개요

브라우저의 캔버스에 최대 3개의 함수를 동시에 그릴 수 있는 정적 HTML/JavaScript 도구입니다.

주요 파일:
- `index.html`: UI
- `script.js`: 그래프 계산 및 렌더링
- `style.css`: 스타일

## 기능

- 최대 3개 함수 동시 표시
- 확대/축소와 드래그 이동
- `sin`, `cos`, `atan`, `sqrt`, `e^x` 같은 식 입력
- 절편 표시 보조
- 음수 밑의 분수 지수 같은 일부 케이스 보정

## 실행 방법

정적 파일 서버로 실행하면 됩니다.

```bash
python -m http.server 8000
```

브라우저에서 `http://localhost:8000`으로 접속합니다.
