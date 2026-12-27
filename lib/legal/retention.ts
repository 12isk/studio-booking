/** How long personal data is kept. The pages say these numbers and purge_personal_data() applies them (a test compares). */
export const RETENTION = { guestYears: 3, emailMonths: 12, codeHours: 24, invitationDays: 30 } as const;
