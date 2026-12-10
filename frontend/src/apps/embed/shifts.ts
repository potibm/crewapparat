export interface MyShift {
  role: "infodesk" | "main-organizer";
  title: string;
  start: string;
  end: string;
}

export interface MyShiftsResponse {
  event_year?: string;
  shifts: MyShift[];
}

export interface ShiftDay {
  key: string;
  label: string;
  shifts: MyShift[];
}

/** Groups shifts by local calendar day, keeping their order. */
export const groupShiftsByDay = (
  shifts: MyShift[],
  locale: string,
): ShiftDay[] => {
  const dayLabel = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const days: ShiftDay[] = [];

  for (const shift of shifts) {
    const start = new Date(shift.start);
    const key = `${start.getFullYear()}-${start.getMonth()}-${start.getDate()}`;
    const last = days.at(-1);
    if (last?.key === key) {
      last.shifts.push(shift);
    } else {
      days.push({ key, label: dayLabel.format(start), shifts: [shift] });
    }
  }

  return days;
};

export const isRunning = (shift: MyShift, now: Date): boolean =>
  new Date(shift.start) <= now && now < new Date(shift.end);
