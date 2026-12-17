# 하루 한 장 키즈 신문 · The Kids Daily

예비 초4 눈높이의 하루 한 장 어린이 신문. 같은 지면을 **한국어**와 **쉬운 영자신문**으로 바꿔 읽고,
**A4 두 장**(1면·2면)으로 인쇄하거나 PDF로 저장할 수 있습니다.

- 웹: https://nhyeji.github.io/moon-reading-room/kids-news/
- 미니앱: `mini-app create kids-news/index.html --icon 📰` 로 만든 탭

## 구성

```
kids-news/
├─ index.html                 껍데기(제호·컨트롤·탭·본문 자리)
├─ styles.css                 화면용 + @media print(A4 2쪽)
├─ app.js                     렌더러(기사·퍼즐·퀴즈)와 상호작용
├─ build_data.py              issues.json → issues.js 생성
├─ data/
│  ├─ issues.json             신문 데이터(단일 원본)
│  └─ issues.js               위 파일을 그대로 담은 스크립트(미니앱용)
└─ assets/issue-001/          호수별 그림(webp)
```

페이지는 `window.KIDS_NEWS_DATA`(data/issues.js)를 읽습니다. 미니앱은 자기 폴더의 JSON을
`fetch`로 읽을 수 없어서, 같은 내용을 스크립트로 한 번 더 담아 둡니다. 웹에서는 그 스크립트가
없을 때만 `data/issues.json`을 fetch합니다.

## 새 호 만들기

1. `data/issues.json`의 `issues` 배열에 항목을 하나 더 넣습니다. 문구는 `{"ko": "...", "en": "..."}`
   형태로 두 언어를 함께 적습니다.
2. 그림을 `assets/issue-00N/`에 넣고, 4:3 · 긴 변 1024px · WebP(품질 84)로 줄입니다.
3. `python3 build_data.py` 로 `data/issues.js`를 다시 만듭니다.
4. `moon-reading-room-pages/`에서 `git add kids-news && git commit && git push`.
   GitHub Pages가 1분 안에 새로 배포합니다.
5. 미니앱은 `mini-app update <id> --file kids-news/index.html --seen <marker>` 로 갱신합니다.

## 퍼즐 렌더러

`puzzles` 배열의 `type`으로 렌더러가 갈립니다. 호수마다 필요한 것만 넣으면 됩니다.

| type | 설명 | 데이터 |
| --- | --- | --- |
| `sudoku4` | 4×4 미니 스도쿠(유일해 검증본) | `givens` 4×4, `solution` 4×4 |
| `crossword` | 가로세로 낱말퍼즐 | `rows`, `cols`, `blocks`(선택), `entries[{no,dir,row,col,answer,clue,hint}]` |
| `wordsearch` | 숨은글자찾기 | `rows`·`cols`(생략 시 grid에서), `grid`(문자열 배열), `words[{word,clue}]` |
| `thinking_quiz` / `english_quiz` | 선택지형 사고력·영재원·영어 퀴즈 | `items[{tag,q,choices[],answer,explain}]` |
| `personality_quiz` | 성향 미니 퀴즈 | `items[{q,choices[{text,trait}]}]`, `results[{trait,title,text}]` |

스도쿠 `givens`는 반드시 **유일해**여야 합니다. 새 퍼즐을 넣을 때는 해가 하나뿐인지 확인하세요.

## 인쇄

`@media print`에서 컨트롤·탭을 숨기고 1면은 A4 1쪽, 2면은 A4 2쪽으로 나눕니다.
2면은 `column-count:2`로 흘려보내 두 단의 높이를 맞춥니다. 인쇄 결과는 항상 2쪽이어야 하며,
내용을 늘리면 `styles.css`의 인쇄용 글자 크기·여백을 함께 조정해야 합니다.

날씨는 Apple Weather와 AirKorea(광진구 측정소) 값을 쓰고, 지면 하단에 출처 표기를 함께 넣습니다.

## 개인정보

이 신문에는 아이의 실명·학교·연락처 등 개인정보를 넣지 않습니다. 기사 속 인물은 모두 공개 보도에
나온 사람 또는 가상의 인물입니다.
