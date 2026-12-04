"use client";

import { useState } from "react";

export default function AttendancePage() {
  const [selectedMonth, setSelectedMonth] = useState("December 2026");

  const today = new Date();

  const formattedDate = today.toLocaleDateString("en-PH", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <main className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto bg-white p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-bold text-[#24363B]">
          Time-in / Time-out
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Manage your daily attendance and view your attendance history.
        </p>
      </div>

      <section className="rounded-2xl border border-[#D1D5DB] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-[#64748B]">
              Today's Date
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#24363B]">
              {formattedDate}
            </h2>
          </div>

          <span className="w-fit rounded-full bg-[#F3F4F6] px-4 py-2 text-xs font-semibold text-[#64748B]">
            Attendance not yet recorded
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0EA] text-[#3F7657]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-5 w-5"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
              </div>

              <div>
                <p className="text-sm font-medium text-[#64748B]">
                  Time In
                </p>
                <p className="mt-1 text-2xl font-bold text-[#24363B]">
                  --:--
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs text-[#94A3B8]">
              Your recorded arrival time will appear here.
            </p>
          </div>

          <div className="rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0EA] text-[#3F7657]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="h-5 w-5"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l-3 2" />
                </svg>
              </div>

              <div>
                <p className="text-sm font-medium text-[#64748B]">
                  Time Out
                </p>
                <p className="mt-1 text-2xl font-bold text-[#24363B]">
                  --:--
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs text-[#94A3B8]">
              Your recorded departure time will appear here.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-[#3F7657] px-5 text-sm font-semibold text-white opacity-60"
          >
            Time In
          </button>

          <button
            type="button"
            disabled
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-5 text-sm font-semibold text-[#64748B] opacity-60"
          >
            Time Out
          </button>
        </div>

        <p className="mt-3 text-center text-xs text-[#94A3B8]">
          Attendance actions will be enabled after HR integration is connected.
        </p>
      </section>

      <section className="flex min-h-[300px] flex-col overflow-hidden rounded-2xl border border-[#D1D5DB] bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-[#E5E7EB] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-[#24363B]">
              Attendance History
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Review your previous attendance records.
            </p>
          </div>

          <select
            value={selectedMonth}
            onChange={(event) => setSelectedMonth(event.target.value)}
            className="h-10 rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#24363B] outline-none focus:border-[#3F7657] focus:ring-2 focus:ring-[#3F7657]/10"
          >
            <option>December 2026</option>
            <option>November 2026</option>
            <option>October 2026</option>
          </select>
        </div>

        <div className="flex-1 overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-[#F9FAFB] text-xs text-[#64748B]">
              <tr>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Time In</th>
                <th className="px-5 py-4 font-semibold">Time Out</th>
                <th className="px-5 py-4 font-semibold">Status</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td
                  colSpan={4}
                  className="px-5 py-16 text-center text-sm text-[#94A3B8]"
                >
                  No attendance records to display.
                  <p className="mt-1 text-xs">
                    Your HR attendance records will appear here.
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}