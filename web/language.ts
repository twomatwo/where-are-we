// The server selects the interface language for this session. Project text
// (titles, plans, reported metrics) always comes directly from the files.
export const english = document.documentElement.lang === 'en'
export const locale = english ? 'en-US' : 'zh-CN'
export const t = (zh: string, en: string) => english ? en : zh
export const brand = t('Where Are We? · 进展如何？', 'Where Are We?')
