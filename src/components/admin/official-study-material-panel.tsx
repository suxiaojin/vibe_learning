"use client";

import { type ChangeEvent, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, FileText, Globe2, Lock, Pencil, Trash2, Upload, X } from "lucide-react";
import { ProjectDiamondPriceSetting } from "@/components/admin/project-diamond-price-setting";
import { ProjectPurchaseUsers } from "@/components/admin/project-purchase-users";
import { DismissibleDetails } from "@/components/dismissible-details";

type ScopeOption = {
  id: string;
  ownerId: string;
  name: string;
  province: string;
  studySystem: string;
  type: "major" | "public_subject";
};
type ScopeReference = { id: string; name: string };
type Category = { id: string; name: string };

export type AdminOfficialStudyMaterial = {
  id: string;
  diamondPrice: number;
  title: string;
  description: string | null;
  tag: string | null;
  categoryId: string | null;
  fileType: "pdf" | "word";
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileStatus: "uploading" | "ready" | "failed";
  processingError: string | null;
  visibility: "draft" | "public" | "offline";
  sortOrder: number;
  publishedAt: Date | string | null;
  createdAt: Date | string;
  courseId: string | null;
  majorId: string | null;
  publicSubjectId: string | null;
  hasScopedCourses: boolean;
  scopes: Array<{ regionMajorId: string | null; regionPublicSubjectId: string | null }>;
  course: ScopeReference | null;
  major: ScopeReference | null;
  publicSubject: ScopeReference | null;
  createdBy: { id: string; username: string };
};

type EditDraft = {
  id: string;
  title: string;
  description: string;
  tag: string;
  categoryId: string;
  scopeValues: string[] | null;
  scopesChanged: boolean;
  sortOrder: string;
};

type UploadResult = { name: string; state: "uploading" | "done" | "failed"; message?: string };

export function OfficialStudyMaterialPanel({
  initialMaterials,
  initialCategories,
  scopes,
  purchaseCounts
}: {
  initialMaterials: AdminOfficialStudyMaterial[];
  initialCategories: Category[];
  scopes: ScopeOption[];
  purchaseCounts: Record<string, number>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadCategoryRef = useRef<string | null>(null);
  const [materials, setMaterials] = useState(initialMaterials);
  const [categories, setCategories] = useState(initialCategories);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState<UploadResult[]>([]);
  const [editing, setEditing] = useState<EditDraft | null>(null);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const tagOptions = buildTagOptions(materials);
  const selectedCategory = categories.find((category) => category.id === selectedCategoryId);
  const categoryMaterials = materials.filter((material) => (material.categoryId || "") === selectedCategoryId);
  const needsCourseSelection = Boolean(editing?.scopesChanged && editing.scopeValues?.length === 0);

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    const invalid = files.find((file) => !isSupportedFile(file));
    if (invalid) {
      setError(`${invalid.name} 不是 PDF 文件。`);
      return;
    }
    const existingFileNames = new Set(materials.map((material) => normalizeFileName(material.originalFileName)));
    const existing = files.find((file) => existingFileNames.has(normalizeFileName(file.name)));
    if (existing) {
      setError(`已存在同名文件“${existing.name}”，禁止重复上传。`);
      return;
    }
    const selectedFileNames = new Set<string>();
    const repeated = files.find((file) => {
      const normalizedName = normalizeFileName(file.name);
      if (selectedFileNames.has(normalizedName)) {
        return true;
      }
      selectedFileNames.add(normalizedName);
      return false;
    });
    if (repeated) {
      setError(`本次选择中包含同名文件“${repeated.name}”，禁止重复上传。`);
      return;
    }
    setError("");
    setUploadResults([]);
    const acceptedFiles = files.slice(0, 30);
    if (files.length > acceptedFiles.length) {
      setMessage("单次最多上传 30 份资料，已保留前 30 份。");
    }
    void uploadFiles(acceptedFiles, uploadCategoryRef.current);
  }

  async function uploadFiles(files: File[], categoryId: string | null) {
    if (files.length === 0 || isUploading) {
      return;
    }
    setIsUploading(true);
    setError("");
    setMessage("");
    const results: UploadResult[] = files.map((file) => ({ name: file.name, state: "uploading" }));
    setUploadResults(results);
    let successCount = 0;

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      try {
        const formData = new FormData();
        formData.set("file", file);
        if (categoryId) formData.set("categoryId", categoryId);
        const payload = await sendRequest<{ material: AdminOfficialStudyMaterial }>(
          "/api/admin/study-materials",
          { method: "POST", body: formData }
        );
        successCount += 1;
        setMaterials((current) => [payload.material, ...current]);
        results[index] = { name: file.name, state: "done" };
      } catch (caught) {
        results[index] = {
          name: file.name,
          state: "failed",
          message: caught instanceof Error ? caught.message : "上传失败"
        };
      }
      setUploadResults([...results]);
    }

    setIsUploading(false);
    if (successCount === files.length) {
      setMessage(`已上传 ${successCount} 份资料，当前为草稿，请预览后发布。`);
    } else {
      setError(`成功 ${successCount} 份，失败 ${files.length - successCount} 份。`);
    }
  }

  async function createCategory() {
    if (!categoryName.trim() || creatingCategory) return;
    setCreatingCategory(true);
    setError("");
    setMessage("");
    try {
      const payload = await sendRequest<{ category: Category }>("/api/admin/study-materials/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: categoryName.trim() })
      });
      setCategories((current) => [...current, payload.category]);
      setSelectedCategoryId(payload.category.id);
      setCategoryName("");
      setMessage("分类已创建。");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "创建分类失败，请稍后重试。");
    } finally {
      setCreatingCategory(false);
    }
  }

  function openEdit(material: AdminOfficialStudyMaterial) {
    const scopeValues = material.hasScopedCourses
      ? material.scopes.flatMap((scope) => scope.regionMajorId
        ? [`major:${scope.regionMajorId}`]
        : scope.regionPublicSubjectId ? [`public_subject:${scope.regionPublicSubjectId}`] : [])
      : material.majorId || material.publicSubjectId
        ? scopes.filter((scope) =>
          (scope.type === "major" && scope.ownerId === material.majorId)
          || (scope.type === "public_subject" && scope.ownerId === material.publicSubjectId)
        ).map((scope) => `${scope.type}:${scope.id}`)
        : null;
    setEditing({
      id: material.id,
      title: material.title,
      description: material.description || "",
      tag: material.tag || "",
      categoryId: material.categoryId || "",
      scopeValues,
      scopesChanged: false,
      sortOrder: String(material.sortOrder)
    });
    setError("");
  }

  async function saveEdit() {
    if (!editing || !editing.title.trim() || busyId || needsCourseSelection) {
      return;
    }
    const saved = await mutateMaterial(editing.id, {
      action: "update",
      title: editing.title.trim(),
      description: editing.description.trim(),
      tag: editing.tag.trim(),
      categoryId: editing.categoryId || null,
      ...(editing.scopesChanged ? { scopeValues: editing.scopeValues ?? [] } : {}),
      sortOrder: Number(editing.sortOrder || 0)
    });
    if (saved) {
      setEditing(null);
      setMessage("资料信息已保存。");
    }
  }

  async function changeVisibility(material: AdminOfficialStudyMaterial, action: "publish" | "unpublish") {
    if (action === "unpublish" && !window.confirm("确认下架这份资料？学生将立即无法继续查看。")) {
      return;
    }
    const saved = await mutateMaterial(material.id, { action });
    if (saved) {
      setMessage(action === "publish" ? "资料已发布到学生端公开项目。" : "资料已下架，原文件仍保留在 MinIO。");
    }
  }

  async function removeMaterial(material: AdminOfficialStudyMaterial) {
    if (!window.confirm("确认删除这份官方资料？数据库记录和 MinIO 原文件都会永久删除，无法恢复。")) {
      return;
    }
    setBusyId(material.id);
    setError("");
    try {
      await sendRequest(`/api/admin/study-materials/${material.id}`, { method: "DELETE" });
      setMaterials((current) => current.filter((item) => item.id !== material.id));
      setMessage("资料及 MinIO 原文件已删除。");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除失败，请稍后重试。");
    } finally {
      setBusyId("");
    }
  }

  async function mutateMaterial(materialId: string, body: Record<string, unknown>) {
    setBusyId(materialId);
    setError("");
    try {
      const payload = await sendRequest<{ material: AdminOfficialStudyMaterial }>(
        `/api/admin/study-materials/${materialId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        }
      );
      setMaterials((current) => current.map((item) => item.id === materialId ? payload.material : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "操作失败，请稍后重试。");
      return false;
    } finally {
      setBusyId("");
    }
    return true;
  }

  return (
    <section className="mt-6 rounded-2xl border border-emerald-100 bg-[linear-gradient(135deg,#f7fff8_0%,#ffffff_58%,#f6fbff_100%)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-ink">官方资料</h2>
          <p className="mt-1 text-sm text-slate-600">选择 PDF 后立即上传为草稿，不进入 AI 解析和知识卡片生成流程。</p>
        </div>
        <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); void createCategory(); }}>
          <input aria-label="新分类名称" className="input w-44" maxLength={50} onChange={(event) => setCategoryName(event.target.value)} placeholder="分类名称" value={categoryName} />
          <button className="primary-button shrink-0" disabled={creatingCategory || !categoryName.trim()} type="submit">{creatingCategory ? "创建中..." : "创建分类"}</button>
        </form>
        <input ref={fileInputRef} className="hidden" type="file" multiple accept=".pdf,application/pdf" onChange={selectFiles} />
      </div>

      {uploadResults.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {uploadResults.map((result) => (
            <span key={result.name} className={`rounded-full px-3 py-1 font-semibold ${result.state === "done" ? "bg-emerald-50 text-emerald-700" : result.state === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`} title={result.message || ""}>
              {result.name} · {result.state === "done" ? "完成" : result.state === "failed" ? result.message || "失败" : "处理中"}
            </span>
          ))}
        </div>
      ) : null}
      {message ? <div className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">{message}</div> : null}
      {error ? <div className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm font-semibold text-red-700">{error}</div> : null}

      <div className="mt-5 grid gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="官方资料分类" className="border-b border-slate-200 md:border-b-0 md:border-r">
          {[{ id: "", name: "其它" }, ...categories].map((category) => {
            const count = materials.filter((material) => (material.categoryId || "") === category.id).length;
            const active = selectedCategoryId === category.id;
            return (
              <button
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center justify-between gap-2 border-l-4 px-4 py-4 text-left text-sm transition ${active ? "border-teal bg-teal/5 font-bold text-ink" : "border-transparent text-slate-600 hover:bg-slate-50"}`}
                key={category.id || "other"}
                onClick={() => setSelectedCategoryId(category.id)}
                type="button"
              >
                <span className="break-words">{category.name}</span>
                <span className="shrink-0 text-xs text-slate-500">{count}</span>
              </button>
            );
          })}
        </nav>

        <section aria-label={`${selectedCategory?.name || "其它"}资料`} className="min-w-0 border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <h3 className="break-words text-base font-bold text-ink">{selectedCategory?.name || "其它"} <span className="text-sm font-normal text-slate-500">（{categoryMaterials.length}）</span></h3>
            <button
              className="primary-button inline-flex items-center gap-2"
              disabled={isUploading}
              onClick={() => { uploadCategoryRef.current = selectedCategoryId || null; fileInputRef.current?.click(); }}
              type="button"
            >
              <Upload size={16} />{isUploading ? "上传中..." : "选择资料"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">资料</th>
                  <th className="px-4 py-3 font-semibold">课程</th>
                  <th className="px-4 py-3 font-semibold">文件状态</th>
                  <th className="px-4 py-3 font-semibold">发布状态</th>
                  <th className="px-4 py-3 font-semibold">上传时间</th>
                  <th className="px-4 py-3 font-semibold">购买用户</th>
                  <th className="px-4 py-3 font-semibold">操作</th>
                </tr>
              </thead>
              <tbody>
                {categoryMaterials.length === 0 ? (
                  <tr><td className="px-4 py-10 text-center text-slate-400" colSpan={7}>暂无资料</td></tr>
                ) : categoryMaterials.map((material) => (
                  <tr className="border-t border-slate-100 align-top" key={material.id}>
                    <td className="px-4 py-4">
                      <div className="flex max-w-[330px] gap-3">
                        <FileText className={material.fileType === "pdf" ? "mt-0.5 shrink-0 text-red-500" : "mt-0.5 shrink-0 text-blue-600"} size={20} />
                        <div className="min-w-0">
                          <Link className="break-words font-semibold text-ink hover:text-teal hover:underline" href={`/sxjvbcontrol/ai-study-projects/materials/${material.id}/preview`}>{material.title}</Link>
                          <p className="mt-1 truncate text-xs text-slate-400" title={material.originalFileName}>{material.originalFileName} · {formatBytes(material.fileSizeBytes)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-slate-600">{getMaterialScopeName(material, scopes)}</td>
                    <td className="px-4 py-4"><FileStatusBadge material={material} /></td>
                    <td className="px-4 py-4"><VisibilityBadge visibility={material.visibility} /></td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-500">{formatDate(material.createdAt)}</td>
                    <td className="px-4 py-4"><ProjectPurchaseUsers kind="official" projectId={material.id} title={material.title} purchaseCount={purchaseCounts[material.id] ?? 0} /></td>
                    <td className="px-4 py-4">
                      <div className="flex min-w-[280px] flex-wrap gap-2">
                        <ProjectDiamondPriceSetting kind="official" projectId={material.id} title={material.title} diamondPrice={material.diamondPrice} disabled={busyId === material.id} onSaved={(diamondPrice) => setMaterials((current) => current.map((item) => item.id === material.id ? { ...item, diamondPrice } : item))} />
                        <button className="secondary-button inline-flex items-center gap-1 px-3 py-2 text-xs" disabled={busyId === material.id} onClick={() => openEdit(material)} type="button"><Pencil size={14} />编辑</button>
                        {material.visibility === "public" ? (
                          <button className="secondary-button inline-flex items-center gap-1 px-3 py-2 text-xs" disabled={busyId === material.id} onClick={() => void changeVisibility(material, "unpublish")} type="button"><Lock size={14} />下架</button>
                        ) : (
                          <button className="secondary-button inline-flex items-center gap-1 px-3 py-2 text-xs" disabled={busyId === material.id || material.fileStatus !== "ready"} onClick={() => void changeVisibility(material, "publish")} type="button"><Globe2 size={14} />发布</button>
                        )}
                        <button className="secondary-button inline-flex items-center gap-1 px-3 py-2 text-xs text-red-700" disabled={busyId === material.id} onClick={() => void removeMaterial(material)} type="button"><Trash2 size={14} />删除</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-20">
          <div className="max-h-[calc(100vh-7rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-ink">编辑官方资料</h3>
              <button className="grid size-9 place-items-center rounded-full hover:bg-slate-100" disabled={Boolean(busyId)} onClick={() => setEditing(null)} type="button"><X size={20} /></button>
            </div>
            <div className="mt-5 grid gap-4">
              <label className="label">标题<input className="input mt-1" maxLength={120} onChange={(event) => setEditing({ ...editing, title: event.target.value })} value={editing.title} /></label>
              <label className="label">简介<textarea className="input mt-1 min-h-24" maxLength={2000} onChange={(event) => setEditing({ ...editing, description: event.target.value })} value={editing.description} /></label>
              <label className="label">资料分类
                <select className="input mt-1" onChange={(event) => setEditing({ ...editing, categoryId: event.target.value })} value={editing.categoryId}>
                  <option value="">其它</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <OfficialMaterialCoursePicker
                onChange={(scopeValues) => setEditing({ ...editing, scopeValues, scopesChanged: true })}
                scopes={scopes}
                selectedValues={editing.scopeValues}
              />
              {needsCourseSelection ? (
                <p className="-mt-2 text-xs text-amber-700">请选择课程，或设为所有课程。</p>
              ) : !editing.scopesChanged && editing.scopeValues?.length === 0 ? (
                <p className="-mt-2 text-xs text-amber-700">原有关联已不可用，请重新选择课程或设为所有课程。</p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="label">
                  Tag
                  <input
                    className="input mt-1"
                    list="official-material-tag-options"
                    maxLength={50}
                    onChange={(event) => setEditing({ ...editing, tag: event.target.value })}
                    placeholder="输入或选择"
                    value={editing.tag}
                  />
                  <datalist id="official-material-tag-options">
                    {tagOptions.map((tag) => <option key={tag} value={tag} />)}
                  </datalist>
                </label>
                <label className="label">排序权重<input className="input mt-1" max={10000} min={-10000} onChange={(event) => setEditing({ ...editing, sortOrder: event.target.value })} type="number" value={editing.sortOrder} /></label>
              </div>
              {error && <p className="text-sm font-medium text-red-700" role="alert">{error}</p>}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button className="secondary-button" disabled={Boolean(busyId)} onClick={() => setEditing(null)} type="button">取消</button>
              <button className="primary-button" disabled={Boolean(busyId) || !editing.title.trim() || needsCourseSelection} onClick={() => void saveEdit()} type="button">{busyId ? "保存中..." : "保存"}</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function OfficialMaterialCoursePicker({
  scopes,
  selectedValues,
  onChange
}: {
  scopes: ScopeOption[];
  selectedValues: string[] | null;
  onChange: (values: string[] | null) => void;
}) {
  const [province, setProvince] = useState("");
  const [studySystem, setStudySystem] = useState("");
  const [search, setSearch] = useState("");
  const provinces = [...new Set(scopes.map((scope) => scope.province))];
  const scopesInProvince = province ? scopes.filter((scope) => scope.province === province) : scopes;
  const studySystems = [...new Set(scopesInProvince.map((scope) => scope.studySystem))];
  const query = search.trim().toLowerCase();
  const filteredScopes = scopesInProvince.filter((scope) =>
    (!studySystem || scope.studySystem === studySystem) && scope.name.toLowerCase().includes(query)
  );
  const allCourses = selectedValues === null;
  const selected = new Set(selectedValues ?? scopes.map((scope) => `${scope.type}:${scope.id}`));
  const filteredValues = filteredScopes.map((scope) => `${scope.type}:${scope.id}`);

  function changeProvince(nextProvince: string) {
    setProvince(nextProvince);
    if (studySystem && !scopes.some((scope) => (!nextProvince || scope.province === nextProvince) && scope.studySystem === studySystem)) {
      setStudySystem("");
    }
  }

  return (
    <fieldset className="min-w-0">
      <legend className="label">所属课程（可多选）</legend>
      <DismissibleDetails className="group relative mt-1">
        <summary className="input flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
          <span>
            {allCourses ? "所有课程" : selected.size ? `已选 ${selected.size} 项` : "请选择课程"}
          </span>
          <ChevronDown aria-hidden="true" className="shrink-0 text-slate-500 group-open:rotate-180" size={16} />
        </summary>
        <div className="absolute inset-x-0 top-full z-10 mt-1 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0 text-xs font-medium text-slate-600">
              省份
              <select className="input mt-1 min-h-9 py-1" onChange={(event) => changeProvince(event.target.value)} value={province}>
                <option value="">全部省份</option>
                {provinces.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs font-medium text-slate-600">
              学制
              <select className="input mt-1 min-h-9 py-1" onChange={(event) => setStudySystem(event.target.value)} value={studySystem}>
                <option value="">全部学制</option>
                {studySystems.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>
          <input
            aria-label="搜索所属课程"
            className="input mt-2 min-h-9 py-1"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索课程"
            value={search}
          />
          <div className="mt-2 flex items-center justify-between gap-2 px-2 text-xs">
            <span className="text-slate-500">显示 {filteredScopes.length} 项</span>
            {(province || studySystem || query) && (
              <button
                className="rounded px-2 py-1 font-semibold text-teal hover:bg-teal/5 disabled:opacity-50"
                disabled={filteredValues.every((value) => selected.has(value))}
                onClick={() => onChange([...new Set([...selected, ...filteredValues])])}
                type="button"
              >
                全选当前结果
              </button>
            )}
          </div>
          <div className="mt-1 max-h-36 space-y-1 overflow-y-auto">
            {filteredScopes.length === 0 ? (
              <p className="px-2 py-3 text-sm text-slate-500">没有匹配的课程。</p>
            ) : filteredScopes.map((scope) => {
              const value = `${scope.type}:${scope.id}`;
              return (
                <label className="flex cursor-pointer items-start gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50" key={value}>
                  <input
                    checked={selected.has(value)}
                    className="mt-1 accent-teal-600"
                    onChange={(event) => onChange(event.target.checked ? [...selected, value] : [...selected].filter((item) => item !== value))}
                    type="checkbox"
                  />
                  <span>{scope.name}{scope.type === "public_subject" ? "（公共课）" : "（专业课）"}</span>
                </label>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <button
              className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              disabled={!allCourses && selected.size === 0}
              onClick={() => onChange([])}
              type="button"
            >
              清空勾选
            </button>
            <button
              aria-pressed={allCourses}
              className="rounded-md bg-teal/10 px-2 py-1 text-xs font-semibold text-teal hover:bg-teal/20 aria-pressed:bg-teal aria-pressed:text-white"
              onClick={() => onChange(null)}
              type="button"
            >
              设为所有课程
            </button>
          </div>
        </div>
      </DismissibleDetails>
    </fieldset>
  );
}

function FileStatusBadge({ material }: { material: AdminOfficialStudyMaterial }) {
  const label = material.fileStatus === "ready" ? "可用" : material.fileStatus === "failed" ? "处理失败" : "处理中";
  const className = material.fileStatus === "ready" ? "bg-emerald-50 text-emerald-700" : material.fileStatus === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700";
  return <span className={`badge ${className}`} title={material.processingError || ""}>{label}</span>;
}

function VisibilityBadge({ visibility }: { visibility: AdminOfficialStudyMaterial["visibility"] }) {
  const label = visibility === "public" ? "已发布" : visibility === "offline" ? "已下架" : "草稿";
  const className = visibility === "public" ? "bg-blue-50 text-blue-700" : visibility === "offline" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700";
  return <span className={`badge ${className}`}>{label}</span>;
}

function getMaterialScopeName(material: AdminOfficialStudyMaterial, scopes: ScopeOption[]) {
  if (material.hasScopedCourses) {
    const selected = new Set(material.scopes.flatMap((scope) => scope.regionMajorId
      ? [`major:${scope.regionMajorId}`]
      : scope.regionPublicSubjectId ? [`public_subject:${scope.regionPublicSubjectId}`] : []));
    return scopes.filter((scope) => selected.has(`${scope.type}:${scope.id}`)).map((scope) => scope.name).join("、") || "已关联课程不可用";
  }
  return material.major?.name || material.publicSubject?.name || material.course?.name || "未指定";
}

async function sendRequest<T = unknown>(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const payload = await response.json().catch(() => null) as { ok?: boolean; data?: T; error?: { message?: string } } | null;
  if (response.ok && payload?.ok) {
    return payload.data as T;
  }
  throw new Error(payload?.error?.message || `请求失败：HTTP ${response.status}`);
}

function isSupportedFile(file: File) {
  return /\.pdf$/i.test(file.name);
}

function formatBytes(value: number) {
  if (value < 1024 * 1024) {
    return `${Math.max(1, Math.round(value / 1024))} KB`;
  }
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function normalizeFileName(value: string) {
  return value.trim().toLowerCase();
}

function buildTagOptions(materials: AdminOfficialStudyMaterial[]) {
  const options = new Map<string, string>();
  for (const material of materials) {
    const tag = material.tag?.trim();
    if (tag && !options.has(tag.toLowerCase())) {
      options.set(tag.toLowerCase(), tag);
    }
  }
  return Array.from(options.values()).sort((left, right) => left.localeCompare(right, "zh-CN"));
}

function formatDate(value: Date | string) {
  return new Date(value).toLocaleString("zh-CN", {
    hour12: false,
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}
