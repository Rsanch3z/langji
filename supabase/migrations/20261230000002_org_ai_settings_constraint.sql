-- 確保高相似度門檻大於候選門檻
alter table org_ai_settings
  add constraint autoconfirm_gt_similarity
    check (autoconfirm_threshold > similarity_threshold);
