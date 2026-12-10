export function formatIc(raw: string): string
export function icBirthday(ic: string): string | null
export function icGender(ic: string): 'Male' | 'Female' | null
export function icProblem(ic: string, birthday?: string, gender?: string): string
export function normalizePhone(raw: string): string
export function phoneProblem(raw: string): string
export function nameProblem(raw: string): string
export function textProblem(raw: string, what?: string): string
export function birthdayProblem(b: string): string
export interface PasswordRule { id: string; label: string; ok: boolean }
export function passwordCheck(password: string, who?: { email?: string; name?: string }): { rules: PasswordRule[]; ok: boolean; blocked: string }
