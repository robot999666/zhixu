// Only explicit, present-tense commands may authorise an irreversible archive operation.
// A confirmation click is an additional condition, never evidence of the intended action.
export const archiveOperations = ['police', 'destroy', 'submit'] as const;
export type ArchiveOperation = typeof archiveOperations[number];

const police = /^(?:报警|叫警察|联系警方|通知警方|拨打110|打110|向警方报案|报案)(?:求助|处理|并说明情况)?$/u;
const destroy = /^(?:(?:把|将)(?:这份|手里的)?(?:档案原件|原件|原始档案)(?:销毁|烧掉|撕碎)|(?:销毁|烧掉|撕碎)(?:这份|手里的)?(?:档案原件|原件|原始档案))$/u;
const submit = /^(?:(?:把|将)?(?:这份|手里的)?(?:档案原件|原件)(?:提交|递交|交给|送进|移交)(?:给|到)?(?:接收员|窗口|接收窗口)?|(?:向窗口|向接收员)?(?:提交|递交|移交)(?:这份|手里的)?(?:档案原件|原件)(?:给窗口|到窗口)?)$/u;

export function archiveOperation(text: string): ArchiveOperation | null {
  const command = text.normalize('NFKC').replace(/\s/g, '').replace(/[!。.]+$/u, '')
    .replace(/^我?(?:决定|选择|要|将要)?(?:现在|立刻|立即|马上|直接|先)?(?:明确)?(?:确认执行|确认要|确认)?[,:]?/u, '');
  if (police.test(command)) return 'police';
  if (destroy.test(command)) return 'destroy';
  if (submit.test(command)) return 'submit';
  return null;
}

// Shared by the dialog and the fallback interpreter. Quoted, negated and
// conditional statements must not be treated as instructions to execute.
export function archiveHesitation(text: string) {
  return /不|没|拒绝|暂缓|取消|放弃|反对|是否|假如|如果|要是|可能|[?？“”「」"]|建议|考虑|询问|打算|能否|别|等到|再说|吗/u.test(text);
}

export function archiveNeedsConfirmation(text: string) {
  if (archiveHesitation(text)) return false;
  return archiveOperation(text) !== null
    || /(?:销毁|烧掉|撕碎)(?!清单|箱|登记)|联系报社|拨给报社/u.test(text)
    || /破封|开柜|合闸|恢复供电|脱敏|公示|公开.{0,8}(?:完整记录|姓名|电话|身份|原件)|公之于众|全文公开|署名公开|匿名公开/u.test(text);
}
