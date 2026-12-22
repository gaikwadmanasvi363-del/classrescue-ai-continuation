
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  GraduationCap,
} from "lucide-react";

const days = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

const schedule = [
  {
    time: "09:00 - 10:00",
    subjects: [
      "SB1 DS (RL) PK",
      "SB1 DT (PGL) XYZ",
      "PS BBG",
      "SB1 WT (INL) RGK",
      "SB1 SEM (ML) SS",
      "DBMS",
    ],
  },
  {
    time: "10:00 - 11:00",
    subjects: [
      "SB2 OS (ML) RGK",
      "SB2 SEM (CSL) AUB",
      "DS PGA",
      "SB2 DBMS (CVL) PT",
      "SB2 WT (INL) SP",
      "OS",
    ],
  },
  {
    time: "11:00 - 11:15",
    break: "SHORT RECESS",
  },
  {
    time: "11:15 - 12:15",
    subjects: [
      "PS BBG",
      "PS BBG",
      "COA VB",
      "DT AUB",
      "COA VB",
      "DS",
    ],
  },
  {
    time: "12:15 - 01:15",
    subjects: [
      "DS PGA",
      "Aptitude",
      "OS RGK",
      "DBMS PT",
      "PS BBG",
      "GFM Meeting",
    ],
  },
  {
    time: "01:15 - 02:00",
    break: "LUNCH BREAK",
  },
  {
    time: "02:00 - 03:00",
    subjects: [
      "DBMS PT",
      "SB1 DBMS (RL) PT",
      "SB1 OS (ML) RGK",
      "DS PGA",
      "OS RGK",
      "",
    ],
  },
  {
    time: "03:00 - 04:00",
    subjects: [
      "SB1 PS-TUT (A-216) RSK",
      "SB2 DS (PL) PGA",
      "SB2 DT (PGL) XYZ",
      "OS RGK",
      "DBMS PT",
      "",
    ],
  },
  {
    time: "04:00 - 05:00",
    break: "GOLDEN HOUR / MENTORING / EXTRA PROJECT HOURS",
  },
];

const labs = [
  ["COMPUTER VISION LAB", "CVL"],
  ["MACHINE LEARNING LAB", "MLL"],
  ["PG LAB", "PGL"],
  ["INNOVATION LAB", "INL"],
  ["CYBER SECURITY LAB", "CSL"],
  ["PROJECT LAB", "PL"],
  ["RESEARCH LAB", "RL"],
  ["MAC LAB", "MACL"],
  ["DATA SCIENCE LAB", "DSL"],
];

export default function TimetablePage() {
  return (
    <main className="min-h-screen bg-[#eef1f5] p-4 text-slate-900 md:p-8">
      <div className="mx-auto max-w-[1500px]">

        <Link
          href="/dashboard"
          className="mb-5 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold shadow-sm hover:bg-slate-100"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <section className="overflow-hidden rounded-2xl bg-white shadow-xl">

          <header className="border-b-4 border-slate-800 px-5 py-7 text-center md:px-10">
            <div className="mb-3 flex items-center justify-center gap-3">
              <GraduationCap size={32} />
              <span className="font-bold tracking-wider">
                CLASSRESCUE AI
              </span>
            </div>

            <h1 className="text-xl font-black uppercase md:text-3xl">
              Weekly Class Time-Table
            </h1>

            <h2 className="mt-2 text-sm font-bold md:text-lg">
              Department of Computer Engineering
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Academic Year 2026-27 | Semester I
            </p>

            <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm font-bold">
              <span>Class: S.Y. B.Tech</span>
              <span>Division: B</span>
              <span>Classroom: A1-202</span>
            </div>
          </header>

          <div className="overflow-x-auto p-3 md:p-6">
            <table className="w-full min-w-[1050px] border-collapse text-center text-xs md:text-sm">
              <thead>
                <tr className="bg-slate-800 text-white">
                  <th className="border border-slate-400 p-3">
                    DAY / TIME
                  </th>
                  {days.map((day) => (
                    <th key={day} className="border border-slate-400 p-3">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {schedule.map((slot) => (
                  <tr key={slot.time}>
                    <th className="whitespace-nowrap border border-slate-300 bg-slate-100 p-3 font-bold">
                      {slot.time}
                    </th>

                    {slot.break ? (
                      <td
                        colSpan={6}
                        className="border border-slate-300 bg-amber-100 p-3 font-extrabold tracking-wide text-amber-900"
                      >
                        {slot.break}
                      </td>
                    ) : (
                      slot.subjects?.map((subject, index) => (
                        <td
                          key={index}
                          className={`border border-slate-300 p-3 font-semibold ${
                            subject.includes("TUT")
                              ? "bg-blue-50"
                              : subject === ""
                              ? "bg-slate-50"
                              : "bg-white hover:bg-cyan-50"
                          }`}
                        >
                          {subject || "—"}
                        </td>
                      ))
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="grid gap-6 p-5 md:grid-cols-2 md:p-7">
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
                <GraduationCap size={20} />
                Subject & Faculty Details
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="bg-slate-800 text-white">
                    <tr>
                      <th className="border p-2 text-left">Subject</th>
                      <th className="border p-2">Initials</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["COA", "VB"],
                      ["DS", "PGA / PK"],
                      ["OS", "RGK"],
                      ["DBMS", "PT"],
                      ["SEMINAR", "AUB / DV / SS"],
                      ["WT", "RGK / SP"],
                      ["DT", "SSS / XYZ"],
                      ["PS", "BBG"],
                      ["PS TUT", "RSK / DRS / BKK"],
                    ].map(([name, initials]) => (
                      <tr key={name}>
                        <td className="border p-2 font-semibold">{name}</td>
                        <td className="border p-2 text-center">{initials}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
                <CalendarDays size={20} />
                Laboratory Details
              </h3>

              <table className="w-full border-collapse text-sm">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="border p-2 text-left">Lab Name</th>
                    <th className="border p-2">Initials</th>
                  </tr>
                </thead>
                <tbody>
                  {labs.map(([name, initials]) => (
                    <tr key={initials}>
                      <td className="border p-2 font-medium">{name}</td>
                      <td className="border p-2 text-center">{initials}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <footer className="flex flex-wrap items-center justify-center gap-2 bg-slate-800 p-4 text-sm text-white">
            <Clock size={16} />
            CLASSRESCUE AI · SMART ACADEMIC SCHEDULING
          </footer>
        </section>
      </div>
    </main>
  );
}
