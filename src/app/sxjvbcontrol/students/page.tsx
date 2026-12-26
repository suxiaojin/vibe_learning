import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { resetStudentPassword, toggleStudentAccountStatus } from "@/app/sxjvbcontrol/actions";
import { StudentPlanEditor } from "@/components/student-plan-editor";
import { AdminDeleteStudentButton } from "@/components/admin-delete-student-button";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cn, formatSeconds } from "@/lib/utils";

const studentStatuses = ["active", "disabled"] as const;
type StudentStatus = (typeof studentStatuses)[number];

const studentSortColumns = [
  { key: "createdAt", label: "注册时间" },
  { key: "lastActiveAt", label: "最后活跃时间" },
  { key: "attempts", label: "答题数" },
  { key: "studySeconds", label: "累计学习" }
] as const;
type StudentSortKey = (typeof studentSortColumns)[number]["key"];
const defaultStudentSort: StudentSortKey = "lastActiveAt";

type SearchParams = {
  keyword?: string;
  status?: string;
  province?: string;
  studySystem?: string;
  majorId?: string;
  sort?: string;
  direction?: string;
  notice?: string;
  error?: string;
};

const statusLabels: Record<StudentStatus, string> = {
  active: "正常",
  disabled: "已禁用"
};

export default async function StudentsPage({
  searchParams
}: {
  searchParams?: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const keyword = params?.keyword?.trim() || "";
  const selectedProvince = params?.province?.trim() || "";
  const selectedStudySystem = params?.studySystem?.trim() || "";
  const selectedMajorId = params?.majorId?.trim() || "";
  const selectedStatus = studentStatuses.includes((params?.status || "") as StudentStatus)
    ? (params?.status as StudentStatus)
    : "";
  const sort = studentSortColumns.find(({ key }) => key === params?.sort)?.key || defaultStudentSort;
  const direction: Prisma.SortOrder = params?.direction === "asc" ? "asc" : "desc";

  const regionWhere: Prisma.RegionWhereInput = {
    ...(selectedProvince ? { province: selectedProvince } : {}),
    ...(selectedStudySystem ? { studySystem: selectedStudySystem } : {})
  };
  const profileWhere: Prisma.StudentProfileWhereInput = {
    ...(selectedProvince || selectedStudySystem ? { region: { is: regionWhere } } : {}),
    ...(selectedMajorId ? { majorId: selectedMajorId } : {})
  };

  const where: Prisma.UserWhereInput = {
    role: "student",
    ...(selectedStatus ? { status: selectedStatus } : {}),
    ...(keyword ? { username: { contains: keyword, mode: "insensitive" } } : {}),
    ...(selectedProvince || selectedStudySystem || selectedMajorId
      ? { studentProfile: { is: profileWhere } }
      : {})
  };
  const filters = {
    keyword,
    status: selectedStatus,
    province: selectedProvince,
    studySystem: selectedStudySystem,
    majorId: selectedMajorId
  };
  const currentPath = buildStudentsPath(filters, sort, direction);
  const orderBy: Prisma.UserOrderByWithRelationInput[] = [
    { createdAt: sort === "createdAt" ? direction : "desc" },
    { id: "asc" }
  ];
  if (sort === "lastActiveAt") orderBy.unshift({ lastActiveAt: { sort: direction, nulls: "last" } });
  if (sort === "attempts") orderBy.unshift({ attempts: { _count: direction } });

  const [students, totalCount, activeCount, disabledCount, regions, majors, planRegions] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy,
      select: {
        id: true,
        username: true,
        status: true,
        createdAt: true,
        lastActiveAt: true,
        _count: {
          select: {
            attempts: true
          }
        },
        studentProfile: {
          select: {
            id: true,
            regionId: true,
            majorId: true,
            publicSubjectId: true,
            region: { select: { province: true, studySystem: true } },
            major: { select: { name: true } }
          }
        }
      }
    }),
    prisma.user.count({ where: { role: "student" } }),
    prisma.user.count({ where: { role: "student", status: "active" } }),
    prisma.user.count({ where: { role: "student", status: "disabled" } }),
    prisma.region.findMany({
      orderBy: [{ province: "asc" }, { studySystem: "asc" }],
      select: { province: true, studySystem: true }
    }),
    prisma.major.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, status: true, regions: { select: { regionId: true, displayName: true } } }
    }),
    prisma.region.findMany({
      where: { status: "active" },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true, province: true, studySystem: true, name: true,
        publicSubjects: { where: { publicSubject: { status: "published" } }, select: { publicSubject: { select: { id: true, name: true } } } },
        majors: { where: { major: { status: "published" } }, select: { displayName: true, major: { select: { id: true, name: true } } } }
      }
    })
  ]);
  const planOptions = planRegions.map((region) => ({
    id: region.id, province: region.province, studySystem: region.studySystem, name: region.name,
    publicSubjects: region.publicSubjects.map(({ publicSubject }) => publicSubject),
    majors: region.majors.map(({ major, displayName }) => ({ id: major.id, name: displayName || major.name }))
  }));
  const studyStats = students.length
    ? await prisma.studyStat.groupBy({
        by: ["userId"],
        where: { userId: { in: students.map((student) => student.id) } },
        _sum: { studySeconds: true }
      })
    : [];
  const studySecondsByUserId = new Map(
    studyStats.map((item) => [item.userId, item._sum.studySeconds ?? 0])
  );
  const getStudySeconds = (studentId: string) => studySecondsByUserId.get(studentId) ?? 0;
  if (sort === "studySeconds") {
    const multiplier = direction === "asc" ? 1 : -1;
    students.sort((left, right) => multiplier * (getStudySeconds(left.id) - getStudySeconds(right.id)));
  }
  const provinces = Array.from(new Set(regions.map((region) => region.province)));
  const studySystems = Array.from(new Set(regions.map((region) => region.studySystem)));

  return (
    <main className="panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">学生管理</h1>
          <p className="mt-1 text-sm text-slate-600">查看学生学习概况，处理账号禁用、启用、密码重置和删除。</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="badge bg-slate-100 text-slate-600">全部 {totalCount}</span>
          <span className="badge bg-teal/10 text-teal">正常 {activeCount}</span>
          <span className="badge bg-coral/10 text-coral">已禁用 {disabledCount}</span>
        </div>
      </div>

      {params?.notice ? <div className="mt-4 rounded-2xl bg-teal/10 p-3 text-sm font-semibold text-teal">{params.notice}</div> : null}
      {params?.error ? <div className="mt-4 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">{params.error}</div> : null}

      <form className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_140px_140px_190px_160px_auto]" action="/sxjvbcontrol/students">
        <input type="hidden" name="sort" value={sort} />
        <input type="hidden" name="direction" value={direction} />
        <div>
          <label className="label">搜索学生</label>
          <input className="input" name="keyword" defaultValue={keyword} placeholder="输入用户名" />
        </div>
        <div>
          <label className="label">省份</label>
          <select className="input" name="province" defaultValue={selectedProvince}>
            <option value="">全部省份</option>
            {provinces.map((province) => (
              <option key={province} value={province}>{province}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">学制</label>
          <select className="input" name="studySystem" defaultValue={selectedStudySystem}>
            <option value="">全部学制</option>
            {studySystems.map((studySystem) => (
              <option key={studySystem} value={studySystem}>{studySystem}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">专业</label>
          <select className="input" name="majorId" defaultValue={selectedMajorId}>
            <option value="">全部专业</option>
            {majors.map((major) => (
              <option key={major.id} value={major.id}>{major.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">账号状态</label>
          <select className="input" name="status" defaultValue={selectedStatus}>
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已禁用</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button className="primary-button" type="submit">筛选</button>
          <Link className="secondary-button" href={buildStudentsPath({}, sort, direction)}>清空</Link>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr className="text-slate-500">
              <th className="border-b border-slate-200 py-3 pr-4 font-semibold">学生</th>
              <th className="border-b border-slate-200 py-3 pr-4 font-semibold">状态</th>
              {studentSortColumns.map(({ key, label }) => {
                const isSorted = key === sort;
                const nextDirection = isSorted && direction === "desc" ? "asc" : "desc";
                const SortIcon = isSorted ? (direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                return (
                  <th
                    aria-sort={isSorted ? (direction === "asc" ? "ascending" : "descending") : undefined}
                    className="border-b border-slate-200 py-3 pr-4 font-semibold"
                    key={key}
                    scope="col"
                  >
                    <Link
                      aria-label={`${label}，点击${nextDirection === "asc" ? "升序" : "降序"}排列`}
                      className={cn("inline-flex min-h-6 items-center gap-1 whitespace-nowrap hover:text-teal", isSorted && "text-teal")}
                      href={buildStudentsPath(filters, key, nextDirection)}
                    >
                      {label}
                      <SortIcon aria-hidden="true" size={14} />
                    </Link>
                  </th>
                );
              })}
              <th className="border-b border-slate-200 py-3 pr-4 font-semibold">专业</th>
              <th className="border-b border-slate-200 py-3 font-semibold">操作</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td className="py-8 text-center text-slate-500" colSpan={8}>没有找到符合条件的学生。</td>
              </tr>
            ) : students.map((student) => {
              const totalSeconds = getStudySeconds(student.id);
              const regionId = student.studentProfile?.regionId;
              const currentMajorId = student.studentProfile?.majorId;
              const currentMajor = majors.find((major) => major.id === currentMajorId);
              const majorName = currentMajor?.regions.find((binding) => binding.regionId === regionId)?.displayName || student.studentProfile?.major?.name;
              const profileParts = [
                student.studentProfile?.region?.province,
                student.studentProfile?.region?.studySystem,
                majorName ? (majorName.endsWith("专业") ? majorName : `${majorName}专业`) : null
              ].filter((value): value is string => Boolean(value));
              const majorLabel = profileParts.length === 3
                ? profileParts.join("-")
                : profileParts.length
                  ? `${profileParts.join("-")}（资料未完善）`
                  : "资料未完善";
              return (
                <tr key={student.id} className="align-top text-slate-700">
                  <td className="border-b border-slate-100 py-4 pr-4 font-semibold text-ink">
                    <Link className="text-ink hover:text-teal hover:underline" href={`/sxjvbcontrol/students/${student.id}`}>
                      {student.username}
                    </Link>
                  </td>
                  <td className="border-b border-slate-100 py-4 pr-4">
                    <StatusBadge status={student.status} />
                  </td>
                  <td className="border-b border-slate-100 py-4 pr-4">{formatDate(student.createdAt)}</td>
                  <td className="border-b border-slate-100 py-4 pr-4">
                    {student.lastActiveAt ? formatDate(student.lastActiveAt) : "暂无"}
                  </td>
                  <td className="border-b border-slate-100 py-4 pr-4">{student._count.attempts}</td>
                  <td className="border-b border-slate-100 py-4 pr-4">{formatSeconds(totalSeconds)}</td>
                  <td className="border-b border-slate-100 py-4 pr-4">
                    <div>{majorLabel}</div>
                    <StudentPlanEditor
                      studentId={student.id}
                      username={student.username}
                      returnTo={currentPath}
                      initialProfile={student.studentProfile ? {
                        id: student.studentProfile.id,
                        regionId: student.studentProfile.regionId,
                        majorId: student.studentProfile.majorId,
                        publicSubjectId: student.studentProfile.publicSubjectId
                      } : null}
                      regions={planOptions}
                    />
                  </td>
                  <td className="border-b border-slate-100 py-4">
                    <div className="flex min-w-[360px] flex-wrap gap-2">
                      <Link className="secondary-button px-3 py-2 text-xs" href={`/sxjvbcontrol/students/${student.id}`}>查看详情</Link>
                      <form action={toggleStudentAccountStatus}>
                        <input type="hidden" name="id" value={student.id} />
                        <input type="hidden" name="returnTo" value={currentPath} />
                        <button className="secondary-button px-3 py-2 text-xs" type="submit">
                          {student.status === "disabled" ? "启用" : "禁用"}
                        </button>
                      </form>
                      <details className="relative">
                        <summary className="secondary-button cursor-pointer list-none px-3 py-2 text-xs [&::-webkit-details-marker]:hidden">重置密码</summary>
                        <form action={resetStudentPassword} className="absolute right-0 z-10 mt-2 grid w-64 gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                          <input type="hidden" name="id" value={student.id} />
                          <input type="hidden" name="returnTo" value={currentPath} />
                          <label className="label">新密码</label>
                          <input className="input" name="password" type="password" minLength={6} required />
                          <button className="primary-button w-full py-2 text-xs" type="submit">确认重置</button>
                        </form>
                      </details>
                      <AdminDeleteStudentButton
                        studentId={student.id}
                        username={student.username}
                        returnTo={currentPath}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function buildStudentsPath(
  { keyword, status, province, studySystem, majorId }: {
    keyword?: string;
    status?: string;
    province?: string;
    studySystem?: string;
    majorId?: string;
  },
  sort: StudentSortKey,
  direction: Prisma.SortOrder
) {
  const params = new URLSearchParams();
  if (keyword) {
    params.set("keyword", keyword);
  }
  if (status) {
    params.set("status", status);
  }
  if (province) {
    params.set("province", province);
  }
  if (studySystem) {
    params.set("studySystem", studySystem);
  }
  if (majorId) {
    params.set("majorId", majorId);
  }
  if (sort !== defaultStudentSort || direction !== "desc") {
    params.set("sort", sort);
    params.set("direction", direction);
  }
  const query = params.toString();
  return query ? `/sxjvbcontrol/students?${query}` : "/sxjvbcontrol/students";
}

function StatusBadge({ status }: { status: StudentStatus }) {
  return (
    <span className={`badge ${status === "disabled" ? "bg-coral/10 text-coral" : "bg-teal/10 text-teal"}`}>
      {statusLabels[status]}
    </span>
  );
}

function formatDate(date: Date) {
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Shanghai"
  });
}
