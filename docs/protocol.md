# 야마 v2 프로토콜 (마크식 행동 규칙)

서버(arena.js, rules.js)는 Claude가 담당한다. 클라이언트는 이 문서대로 맞춘다. 문서에 없는 필드는 지우지 않고 추가만 한다.
서버 시뮬레이션은 **20 TPS(50ms)** 이고 상태(`state`)는 매 틱 전송한다(20Hz). 보간 간격은 약 50ms.

## 단위
- 길이는 블록, 시간은 틱(1틱 = 50ms) 또는 ms로 명시. 체력은 **반 칸 단위 정수, 최대 20**(하트 10칸, 하트 1칸 = 2).
- 플레이어 몸: 너비 0.6, 키 1.8(웅크리면 1.5), 눈 높이 1.62(웅크리면 1.27).

## 클라이언트 → 서버
`input` (약 30Hz, 활성 중 계속):
```
{type:'input', serial, yaw, pitch, slot:0..8,
 keys:{w,a,s,d,jump,sprint,crouch,hold,use},
 atk:int, uses:int}
```
- `sprint`: Ctrl을 누르는 동안 true. W를 빠르게 두 번 눌러도 true로 유지(앞으로 가는 동안). 멈추면 false.
- `crouch`: Shift를 누르는 동안(웅크리기, 낭떠러지 보호).
- `hold`: 왼쪽 버튼을 누르고 있는 동안 true. `use`: 오른쪽 버튼을 누르고 있는 동안 true.
- `atk`: 왼쪽 클릭(pointerdown)마다 1씩 늘어나는 정수 카운터. `uses`: 오른쪽 클릭마다 1씩 늘어나는 정수 카운터(짧은 클릭이 샘플 사이에 사라지지 않게 하려는 것).
- 이전 `action` 메시지의 `hit`/`use`는 폐지. `take`(전설 무기 줍기, F)만 그대로 유지: `{type:'action', mode:'take', serial, slot, yaw, pitch}`.
- 좌클릭 규칙: 눈앞 사거리(3.0블록) 안에 적이 조준선에 있으면 공격, 아니면 블록을 부수기(누르고 있어야 진행). 우클릭: 손에 든 것이 블록이면 설치, 활이면 당기기, 황금 사과면 먹기.

## 서버 → 클라이언트
`state` (매 틱):
```
{type:'state', score:[a,b], wait, drops:[{id,x,y,z,w,expires}], arrows:[{id,x,y,z,vx,vy,vz}],
 players:[{id,x,y,z,yaw,pitch,hp,maxHp:20,absorb,shield,dead,kills,deaths,serial,selected,crouch,sprint,
           hurt,cool,draw,eat,bag}]}
```
- `hp` 0~20, `absorb` 노란 하트(반 칸 단위, 0~4). `shield` 부활 면역 남은 ms. `dead` 부활까지 남은 ms.
- `hurt`: 피격 후 남은 무적 틱(0이면 없음, 최대 10). 피격 화면 연출에 사용.
- `cool`: 공격 충전율 0~1(1이면 완충). `draw`: 활 당김 0~1. `eat`: 먹는 진행 0~1(0이면 안 먹음).
- `bag`: `{slots:[9개], material}`. 각 칸은 `null` 또는 다음 중 하나:
  - `{k:'sword', tier:0..4}` 검. 피해 4,5,6,7,8(등급 일반·고급·희귀·영웅·전설). 전설(tier 4)만 사망 시 드롭.
  - `{k:'bow', arrows:n}` 활.
  - `{k:'pick'}` 곡괭이(블록 채굴이 빨라짐).
  - `{k:'block', m:블록번호, n:개수}` 블록(번호는 rules.js의 blockNames).
  - `{k:'apple', n:개수}` 황금 사과.
- 기본 배치: 0검 1활 2곡괭이 3·4·5블록(나무4, 바위3, 벽돌6 번호) 6황금 사과, 7·8 비어 있음(null).
- `drops[].w`는 `{k:'sword',tier:4}` 형태.

이벤트 (필요한 사람에게만):
- `{type:'strike', id}`: 누가 팔을 휘둘렀는지(근접 휘두름, 활 발사 포함). 휘두르면서 맞든 안 맞든 보낸다.
- `{type:'hit', value, crit}`: 내가 때린 사실(피해량, 치명타 여부).
- `{type:'hurt', dir:[x,z], value}`: 내가 맞음. `dir`은 맞은 방향(맞은 쪽으로 화면 기울기·붉은 번쩍임용).
- `{type:'crack', pos, stage}`: 블록 부수기 진행. `stage` 0~9, 끝나면 `stage:-1`과 함께 `block` 이벤트(value 0)가 온다.
- `{type:'block', pos, value}`: 블록 설치/제거(기존과 같음).
- `{type:'denied'}`: 시작 지점 근처 블록 사용 거부(기존과 같음).
- `{type:'kill', from, to}`, `{type:'pickup', slot}`, `{type:'protected'}`: 기존과 같음.
- 낙하 피해도 `hurt`로 오며 `dir`은 `[0,0]`.

## 마크식 물리 (서버 쪽, 참고용)
- 걷기 6.476 b/s, 달리기 8.418, 웅크리기 1.943(원작 4.317/5.612/1.295의 1.5배, `rules.js`의 `SPEED`). 점프 초속 0.42 b/tick(높이 약 1.25), 중력 0.08 b/tick², 공기저항 0.98.
- 지면 마찰 0.546, 공중 0.91, 공중 조작 가속 0.02(달리기 점프는 0.026, 달리기 점프 때 앞으로 +0.2).
- 낙하 3블록까지 피해 없음, 이후 블록당 1(반 칸).
- 공격 쿨다운: 검 12.5틱(완충). 피해 = 기본 피해 × (0.2 + 0.8 × 충전²). 낙하 중에 완충으로 때리면 치명타 ×1.5. 달리다 때리면 넉백 증가.
- 피격 후 10틱 무적. 활 완충 20틱, 화살 속도 최대 3.0 b/tick, 완충 피해 9(치명).
