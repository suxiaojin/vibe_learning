ALTER TABLE "policy_options" ADD COLUMN "provinceCode" TEXT;

UPDATE "policy_options" SET "provinceCode" = CASE
    WHEN "label" LIKE '北京%' THEN 'beijing'
    WHEN "label" LIKE '天津%' THEN 'tianjin'
    WHEN "label" LIKE '河北%' THEN 'hebei'
    WHEN "label" LIKE '山西%' THEN 'shanxi'
    WHEN "label" LIKE '内蒙古%' THEN 'neimenggu'
    WHEN "label" LIKE '辽宁%' THEN 'liaoning'
    WHEN "label" LIKE '吉林%' THEN 'jilin'
    WHEN "label" LIKE '黑龙江%' THEN 'heilongjiang'
    WHEN "label" LIKE '上海%' THEN 'shanghai'
    WHEN "label" LIKE '江苏%' THEN 'jiangsu'
    WHEN "label" LIKE '浙江%' THEN 'zhejiang'
    WHEN "label" LIKE '安徽%' THEN 'anhui'
    WHEN "label" LIKE '福建%' THEN 'fujian'
    WHEN "label" LIKE '江西%' THEN 'jiangxi'
    WHEN "label" LIKE '山东%' THEN 'shandong'
    WHEN "label" LIKE '河南%' THEN 'henan'
    WHEN "label" LIKE '湖北%' THEN 'hubei'
    WHEN "label" LIKE '湖南%' THEN 'hunan'
    WHEN "label" LIKE '广东%' THEN 'guangdong'
    WHEN "label" LIKE '广西%' THEN 'guangxi'
    WHEN "label" LIKE '海南%' THEN 'hainan'
    WHEN "label" LIKE '重庆%' THEN 'chongqing'
    WHEN "label" LIKE '四川%' THEN 'sichuan'
    WHEN "label" LIKE '贵州%' THEN 'guizhou'
    WHEN "label" LIKE '云南%' THEN 'yunnan'
    WHEN "label" LIKE '西藏%' THEN 'xizang'
    WHEN "label" LIKE '陕西%' THEN 'shaanxi'
    WHEN "label" LIKE '甘肃%' THEN 'gansu'
    WHEN "label" LIKE '青海%' THEN 'qinghai'
    WHEN "label" LIKE '宁夏%' THEN 'ningxia'
    WHEN "label" LIKE '新疆%' THEN 'xinjiang'
    WHEN "label" LIKE '香港%' THEN 'xianggang'
    WHEN "label" LIKE '澳门%' THEN 'aomen'
    WHEN "label" LIKE '台湾%' THEN 'taiwan'
    ELSE NULL
END WHERE "kind" = 'region';

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "policy_options" WHERE "kind" = 'region' AND "provinceCode" IS NULL) THEN
    RAISE EXCEPTION 'Cannot infer province for one or more policy region options; configure them before migrating';
  END IF;
END $$;

ALTER TABLE "policy_options" ADD CONSTRAINT "policy_options_region_province_check"
  CHECK ("kind" <> 'region' OR "provinceCode" IS NOT NULL);
