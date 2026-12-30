-- 예시 데이터. 모두 가상입니다. 실제 매장 이름, 금액, 직원 이름을 넣지 않습니다.
-- 계정과 오늘 예시(매출·체크·발주)는 scripts/seed-demo.mjs가 넣습니다.

insert into public.stores (name) values ('A매장'), ('B매장'), ('C매장')
on conflict (name) do nothing;

insert into public.order_items (name, unit, sort_order) values
  ('닭다리', '박스', 1),
  ('브로콜리', 'kg', 2),
  ('쌀 20kg', '포', 3),
  ('단호박', '통', 4),
  ('가지', 'kg', 5),
  ('연근', 'kg', 6)
on conflict (name) do nothing;

insert into public.checklist_items (store_id, kind, title, sort_order)
select s.id, t.kind::public.checklist_kind, t.title, t.sort_order
from public.stores s
cross join (values
  ('open', '가스와 전기 확인', 1),
  ('open', '냉장고 온도 확인', 2),
  ('open', '재료 상태 확인', 3),
  ('open', '테이블과 바닥 정리', 4),
  ('open', '포스 켜기', 5),
  ('close', '가스 잠금', 1),
  ('close', '남은 재료 정리', 2),
  ('close', '설거지와 주방 청소', 3),
  ('close', '포스 마감', 4),
  ('close', '문단속', 5)
) as t (kind, title, sort_order)
where s.name in ('A매장', 'B매장', 'C매장')
  and not exists (
    select 1 from public.checklist_items i
    where i.store_id = s.id and i.kind = t.kind::public.checklist_kind and i.title = t.title
  );
