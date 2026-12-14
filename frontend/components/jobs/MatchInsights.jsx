const categories = [
  ["Skills", "skills", 40],
  ["Target title", "title", 20],
  ["Experience", "experience", 15],
  ["Location & work mode", "locationAndMode", 15],
  ["Employment type", "employmentType", 10],
];

export function MatchInsights({ job }) {
  if (typeof job?.matchScore !== "number") return null;

  return (
    <details className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
      <summary className="cursor-pointer text-xs font-semibold text-indigo-700">Why this is a {job.matchScore}% match</summary>
      <div className="mt-3 space-y-3">
        <div className="space-y-2">
          {categories.map(([label, key, max]) => {
            const points = Math.max(0, Math.min(max, Number(job.matchBreakdown?.[key]) || 0));
            return <div key={key}>
              <div className="mb-1 flex justify-between text-[11px] text-slate-500"><span>{label}</span><span>{points}/{max}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(points / max) * 100}%` }} /></div>
            </div>;
          })}
        </div>
        {job.matchedSkills?.length > 0 && <div><p className="mb-1.5 text-xs font-semibold text-slate-700">Profile skills found in the listing</p><div className="flex flex-wrap gap-1.5">{job.matchedSkills.map((skill) => <span key={skill} className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] text-emerald-700">{skill}</span>)}</div></div>}
        {job.missingSkills?.length > 0 && <div><p className="mb-1 text-xs font-semibold text-slate-700">Job tags to review</p><p className="text-xs leading-5 text-slate-500">{job.missingSkills.join(", ")}</p></div>}
        {job.matchReasons?.length > 0 && <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-slate-600">{job.matchReasons.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}</ul>}
        {job.matchConcerns?.length > 0 && <div className="rounded-lg border border-amber-100 bg-amber-50 p-2.5"><p className="mb-1 text-xs font-semibold text-amber-900">Things to check</p><ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-amber-800">{job.matchConcerns.map((concern, index) => <li key={`${concern}-${index}`}>{concern}</li>)}</ul></div>}
        <p className="text-[10px] leading-4 text-slate-400">This is a profile-fit estimate based on the listing data. It does not predict hiring outcomes.</p>
      </div>
    </details>
  );
}
