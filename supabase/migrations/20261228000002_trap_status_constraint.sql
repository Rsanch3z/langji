-- 為 trap_tasks.status 加入 CHECK 約束（安全稽核要求）
-- 防止繞過 API 直接寫入任意狀態值
alter table trap_tasks
  add constraint trap_tasks_status_check
  check (status in (
    'planned','set','trapped','at_vet',
    'chip_found','neutered','already_neutered','vet_declined',
    'released','cancelled'
  ));
