export const studentNavIconSlots = [
  { key: "learn", settingKey: "studentNavIconLearnKey", label: "学习" },
  { key: "course-center", settingKey: "studentNavIconCourseCenterKey", label: "课程中心" },
  { key: "study-buddy", settingKey: "studentNavIconStudyBuddyKey", label: "学习搭子" },
  { key: "buddy-circle", settingKey: "studentNavIconBuddyCircleKey", label: "一起上岸" },
  { key: "profile", settingKey: "studentNavIconProfileKey", label: "个人档案" },
  { key: "more", settingKey: "studentNavIconMoreKey", label: "更多" }
] as const;

export type StudentNavIconKey = (typeof studentNavIconSlots)[number]["key"];
export type StudentNavIconSettingKey = (typeof studentNavIconSlots)[number]["settingKey"];

export function getStudentNavIconSlot(key: string) {
  return studentNavIconSlots.find((slot) => slot.key === key) ?? null;
}

export function getStudentNavIconUrl(key: StudentNavIconKey, storageKey?: string | null) {
  return storageKey ? `/api/student-nav-icons/${key}?v=${encodeURIComponent(storageKey)}` : null;
}

export function getStudentNavIconUrls(settings: Record<StudentNavIconSettingKey, string>) {
  return Object.fromEntries(studentNavIconSlots.map((slot) => [
    slot.key, getStudentNavIconUrl(slot.key, settings[slot.settingKey])
  ])) as Record<StudentNavIconKey, string | null>;
}
