"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Check, CircleUserRound, FileText, GraduationCap, Layers3, LogOut, MapPin, Sparkles, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { LoadingState } from "@/components/ui/LoadingState";
import { Button } from "@/components/ui/Button";

const steps = [
  { title: "About you", subtitle: "Your profile details", icon: CircleUserRound, fields: ["fullName", "phone", "country", "city", "linkedinUrl", "githubUrl", "portfolioUrl"] },
  { title: "Career", subtitle: "Where you are now", icon: BriefcaseBusiness, fields: ["title", "desiredTitles", "yearsExperience", "careerLevel", "employmentStatus", "summary"] },
  { title: "Skills", subtitle: "What you bring", icon: Layers3, fields: ["skills", "programmingLanguages", "frameworks", "tools", "softSkills"] },
  { title: "Experience & education", subtitle: "Your background", icon: GraduationCap, fields: ["company", "experienceTitle", "responsibilities", "degree", "fieldOfStudy", "institution", "graduationYear"] },
  { title: "Preferences", subtitle: "Your next opportunity", icon: MapPin, fields: ["preferredLocation", "preferredType", "employmentTypes", "preferredExperienceLevel", "expectedSalary", "salaryCurrency"] },
  { title: "Review", subtitle: "Check your profile", icon: Sparkles, fields: [] },
];

const schema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120), phone: z.string().max(40), country: z.string().max(100), city: z.string().max(100),
  linkedinUrl: z.string().max(300), githubUrl: z.string().max(300), portfolioUrl: z.string().max(300),
  title: z.string().trim().min(2, "Add your current or target role").max(160), desiredTitles: z.string(), yearsExperience: z.coerce.number().min(0).max(70), careerLevel: z.string(), employmentStatus: z.string(), summary: z.string().max(2000),
  skills: z.string(), programmingLanguages: z.string(), frameworks: z.string(), tools: z.string(), softSkills: z.string(),
  company: z.string(), experienceTitle: z.string(), responsibilities: z.string(), degree: z.string(), fieldOfStudy: z.string(), institution: z.string(), graduationYear: z.string(),
  preferredLocation: z.string(), preferredType: z.enum(["remote", "hybrid", "on-site"]), employmentTypes: z.string(), preferredExperienceLevel: z.string(), expectedSalary: z.string(), salaryCurrency: z.string(),
});

const split = (value = "") => value.split(",").map((part) => part.trim()).filter(Boolean);
const join = (value) => Array.isArray(value) ? value.join(", ") : value || "";
const textInput = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100";

function Field({ label, register, name, placeholder, type = "text", hint, error }) {
  return <label className="block space-y-1.5"><span className="text-sm font-semibold text-slate-700">{label}</span><input className={textInput} type={type} placeholder={placeholder} {...register(name)} />{hint && <span className="block text-xs text-slate-400">{hint}</span>}{error && <span className="block text-xs text-rose-600">{error.message}</span>}</label>;
}

function TextArea({ label, register, name, placeholder, rows = 4 }) {
  return <label className="block space-y-1.5"><span className="text-sm font-semibold text-slate-700">{label}</span><textarea className={`${textInput} resize-y`} rows={rows} placeholder={placeholder} {...register(name)} /></label>;
}

function ProfileWizard({ user }) {
  const router = useRouter();
  const { addToast } = useToast();
  const { updateUser, logout } = useAuth();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeAnalysis, setResumeAnalysis] = useState(null);
  const initial = useMemo(() => {
    const p = user?.profile || {};
    const exp = p.workExperience?.[0] || {};
    const edu = p.educationHistory?.[0] || {};
    return {
      fullName: p.fullName || "", phone: p.phone || "", country: p.country || "", city: p.city || "", linkedinUrl: p.linkedinUrl || "", githubUrl: p.githubUrl || "", portfolioUrl: p.portfolioUrl || "",
      title: p.title || "", desiredTitles: join(p.desiredTitles), yearsExperience: p.yearsExperience ?? 0, careerLevel: p.careerLevel || "", employmentStatus: p.employmentStatus || "", summary: p.summary || "",
      skills: join(p.skills), programmingLanguages: join(p.programmingLanguages), frameworks: join(p.frameworks), tools: join(p.tools), softSkills: join(p.softSkills),
      company: exp.company || "", experienceTitle: exp.title || "", responsibilities: exp.responsibilities || "", degree: edu.degree || p.education || "", fieldOfStudy: edu.fieldOfStudy || "", institution: edu.institution || "", graduationYear: edu.graduationYear ? String(edu.graduationYear) : "",
      preferredLocation: p.preferredLocation || "", preferredType: p.preferredType || "remote", employmentTypes: join(p.employmentTypes), preferredExperienceLevel: p.preferredExperienceLevel || "", expectedSalary: p.expectedSalary ? String(p.expectedSalary) : "", salaryCurrency: p.salaryCurrency || "USD",
    };
  }, [user]);
  const { register, handleSubmit, getValues, trigger, setValue, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: initial });

  const analyzeResume = async () => {
    if (!resumeFile) return;
    setResumeLoading(true);
    setResumeAnalysis(null);
    try {
      const form = new FormData();
      form.append("resume", resumeFile);
      const response = await api.post("/api/users/analyze-resume", form, { headers: { "Content-Type": "multipart/form-data" } });
      setResumeAnalysis(response.data.data.aiData);
      addToast("success", "Resume analyzed. Review the extracted details before applying them.");
    } catch (error) {
      addToast("error", error.message || "Resume analysis failed. Please check the file and try again.");
    } finally { setResumeLoading(false); }
  };

  const applyResume = () => {
    const extracted = resumeAnalysis || {};
    const values = {
      fullName: extracted.fullName, title: extracted.title, yearsExperience: extracted.yearsExperience,
      skills: extracted.skills?.join(", "), programmingLanguages: extracted.programmingLanguages?.join(", "),
      frameworks: extracted.frameworks?.join(", "), tools: extracted.tools?.join(", "), softSkills: extracted.softSkills?.join(", "), summary: extracted.summary,
      company: extracted.workExperience?.[0]?.company, experienceTitle: extracted.workExperience?.[0]?.title,
      responsibilities: extracted.workExperience?.[0]?.responsibilities, degree: extracted.educationHistory?.[0]?.degree,
      fieldOfStudy: extracted.educationHistory?.[0]?.fieldOfStudy, institution: extracted.educationHistory?.[0]?.institution,
      graduationYear: extracted.educationHistory?.[0]?.graduationYear ? String(extracted.educationHistory[0].graduationYear) : undefined,
    };
    Object.entries(values).forEach(([name, value]) => { if (value !== undefined && value !== "") setValue(name, value, { shouldDirty: true, shouldValidate: true }); });
    setResumeAnalysis(null);
    addToast("success", "Resume details added to the form. Review and edit them before saving.");
  };

  const payloadFrom = (values) => ({
    fullName: values.fullName, phone: values.phone, country: values.country, city: values.city,
    linkedinUrl: values.linkedinUrl, githubUrl: values.githubUrl, portfolioUrl: values.portfolioUrl,
    title: values.title, yearsExperience: Number(values.yearsExperience), careerLevel: values.careerLevel, employmentStatus: values.employmentStatus, summary: values.summary,
    preferredLocation: values.preferredLocation, preferredType: values.preferredType, preferredExperienceLevel: values.preferredExperienceLevel, salaryCurrency: values.salaryCurrency,
    desiredTitles: split(values.desiredTitles), skills: split(values.skills), programmingLanguages: split(values.programmingLanguages), frameworks: split(values.frameworks), tools: split(values.tools), softSkills: split(values.softSkills), employmentTypes: split(values.employmentTypes),
    expectedSalary: values.expectedSalary ? Number(values.expectedSalary) : undefined,
    education: values.degree,
    educationHistory: values.degree || values.institution ? [{ degree: values.degree, fieldOfStudy: values.fieldOfStudy, institution: values.institution, ...(values.graduationYear ? { graduationYear: Number(values.graduationYear) } : {}) }] : [],
    workExperience: values.company || values.experienceTitle ? [{ company: values.company, title: values.experienceTitle, responsibilities: values.responsibilities }] : [],
  });

  const save = async (complete, goToDashboard = false) => {
    setSaving(true);
    try {
      const profile = payloadFrom(getValues());
      const response = await api.patch("/api/users/profile", { profile });
      updateUser(response.data.data.user);
      addToast("success", complete
        ? "Your profile is ready. Let’s find your next role."
        : goToDashboard
          ? "Profile progress saved. Opening your dashboard."
          : "Profile progress saved.");
      if (complete || goToDashboard) router.push("/dashboard");
    } catch (error) {
      addToast("error", error.response?.data?.message || "Could not save your profile. Please try again.");
    } finally { setSaving(false); }
  };

  const signOut = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch (error) {
      addToast("error", error.message || "Could not sign out cleanly.");
    } finally {
      router.replace("/login");
      setLoggingOut(false);
    }
  };

  const next = async () => {
    if (step === 0 && !(await trigger(steps[step].fields))) return;
    if (step === 1 && !(await trigger(["title", "yearsExperience"]))) return;
    setStep((value) => Math.min(value + 1, steps.length - 1));
  };
  const active = steps[step];

  return <div className="mx-auto max-w-6xl">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div>
        <p className="text-sm font-semibold text-slate-900">Profile setup</p>
        <p className="mt-1 text-xs text-slate-500">Save your progress and visit jobs whenever you’re ready.</p>
      </div>
      <nav aria-label="Profile navigation" className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => save(false, true)} loading={saving} disabled={loggingOut}>
          Save &amp; go to dashboard
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={signOut} loading={loggingOut} disabled={saving} className="text-slate-600 hover:text-red-700">
          <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
        </Button>
      </nav>
    </header>
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
    <aside className="rounded-3xl bg-slate-950 p-6 text-white shadow-xl shadow-slate-900/10 lg:p-7">
      <div className="mb-10 flex items-center gap-3"><Image src="/favicon.png" alt="" width={40} height={40} className="rounded-xl" /><div><p className="font-bold tracking-tight">Hirelo</p><p className="text-xs text-slate-400">Profile setup</p></div></div>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-indigo-300">Your profile</p>
      <h2 className="mt-3 text-2xl font-bold leading-tight">A little context goes a long way.</h2>
      <p className="mt-3 text-sm leading-6 text-slate-400">Help us find roles that fit your experience, strengths, and plans.</p>
      <div className="mt-8 space-y-2">{steps.map((item, index) => { const Icon = item.icon; return <button key={item.title} onClick={() => setStep(index)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${step === index ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-200"}`}><span className={`grid h-9 w-9 place-items-center rounded-lg ${step === index ? "bg-indigo-500 text-white" : "bg-white/5"}`}>{index < step ? <Check size={17} /> : <Icon size={17} />}</span><span><span className="block text-sm font-semibold">{item.title}</span><span className="block text-xs opacity-70">{item.subtitle}</span></span></button>; })}</div>
      <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-4"><p className="text-sm font-semibold">Your data, your control</p><p className="mt-1 text-xs leading-5 text-slate-400">Save your progress and return whenever you like.</p></div>
    </aside>

    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
      <div className="border-b border-slate-100 px-6 py-5 sm:px-9"><div className="flex items-center justify-between text-xs font-semibold text-slate-500"><span>STEP {String(step + 1).padStart(2, "0")} / 06</span><span>{Math.round((step + 1) / steps.length * 100)}% complete</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${(step + 1) / steps.length * 100}%` }} /></div></div>
      <form onSubmit={handleSubmit(() => save(true))} className="px-6 py-7 sm:px-9 sm:py-9">
        <div className="mb-7"><p className="text-sm font-semibold text-indigo-600">{active.subtitle}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{step === 5 ? "You’re all set to review" : active.title}</h1><p className="mt-2 text-sm text-slate-500">{step === 5 ? "Make sure everything looks right before saving." : "Add what you can now. You can update your profile any time."}</p></div>
        <div className="grid gap-5 sm:grid-cols-2">
          {step === 0 && <><div className="sm:col-span-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm"><FileText size={19} /></span><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">Fill this from your resume</p><p className="mt-1 text-sm text-slate-500">Upload a PDF up to 10 MB. When you select Analyze PDF, Hirelo sends it to Google Gemini to extract details for your review. Review Google’s data policies before sharing your resume. Hirelo processes the file in memory and does not save the PDF.</p><div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center"><input type="file" accept="application/pdf,.pdf" onChange={(event) => { setResumeFile(event.target.files?.[0] || null); setResumeAnalysis(null); }} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-indigo-700" /><button type="button" disabled={!resumeFile || resumeLoading} onClick={analyzeResume} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"><Upload size={16} />{resumeLoading ? "Analyzing…" : "Analyze PDF"}</button></div>{resumeFile && <p className="mt-2 truncate text-xs text-slate-500">Selected: {resumeFile.name}</p>}</div></div>{resumeAnalysis && <div className="mt-4 rounded-xl border border-indigo-100 bg-white p-4"><div className="flex items-center justify-between gap-3"><p className="text-sm font-bold text-slate-900">Extracted details</p><button type="button" onClick={applyResume} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700">Apply to form</button></div><div className="mt-3 flex flex-wrap gap-2">{[resumeAnalysis.fullName, resumeAnalysis.title, ...(resumeAnalysis.skills || [])].filter(Boolean).slice(0, 8).map((item) => <span key={item} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">{item}</span>)}</div><p className="mt-3 text-xs text-slate-500">{resumeAnalysis.summary || "Review extracted fields in the form after applying."}</p></div>}</div><Field label="Full name" name="fullName" register={register} placeholder="e.g. Ayesha Khan" error={errors.fullName} /><Field label="Phone" name="phone" register={register} placeholder="+92 300 1234567" /><Field label="Country" name="country" register={register} placeholder="Pakistan" /><Field label="City" name="city" register={register} placeholder="Lahore" /><Field label="LinkedIn profile" name="linkedinUrl" register={register} placeholder="https://linkedin.com/in/…" /><Field label="GitHub profile" name="githubUrl" register={register} placeholder="https://github.com/…" /><div className="sm:col-span-2"><Field label="Portfolio or personal website" name="portfolioUrl" register={register} placeholder="https://…" /></div></>}
          {step === 1 && <><Field label="Current or target role" name="title" register={register} placeholder="Product Designer" error={errors.title} /><Field label="Roles you’re interested in" name="desiredTitles" register={register} placeholder="Product Designer, UX Designer" hint="Separate multiple roles with commas." /><Field label="Years of experience" name="yearsExperience" register={register} type="number" error={errors.yearsExperience} /><Field label="Career level" name="careerLevel" register={register} placeholder="Mid-level" /><Field label="Current status" name="employmentStatus" register={register} placeholder="Open to opportunities" /><div className="sm:col-span-2"><TextArea label="Professional summary" name="summary" register={register} placeholder="A short introduction highlighting your strengths and the work you enjoy…" /></div></>}
          {step === 2 && <><div className="sm:col-span-2"><TextArea label="Core skills" name="skills" register={register} placeholder="React, Node.js, Product strategy" rows={3} /></div><Field label="Programming languages" name="programmingLanguages" register={register} placeholder="JavaScript, Python" /><Field label="Frameworks" name="frameworks" register={register} placeholder="Next.js, Express" /><Field label="Tools & platforms" name="tools" register={register} placeholder="Figma, Git, AWS" /><div className="sm:col-span-2"><TextArea label="Strengths & soft skills" name="softSkills" register={register} placeholder="Communication, mentoring, problem solving" rows={2} /></div><p className="-mt-3 text-xs text-slate-400 sm:col-span-2">Separate each item with a comma.</p></>}
          {step === 3 && <><p className="text-xs font-bold uppercase tracking-wide text-slate-400 sm:col-span-2">Most recent experience</p><Field label="Company" name="company" register={register} placeholder="Company name" /><Field label="Job title" name="experienceTitle" register={register} placeholder="Your role" /><div className="sm:col-span-2"><TextArea label="What did you work on?" name="responsibilities" register={register} placeholder="Key responsibilities, projects, and achievements…" rows={3} /></div><p className="mt-2 text-xs font-bold uppercase tracking-wide text-slate-400 sm:col-span-2">Education</p><Field label="Degree or qualification" name="degree" register={register} placeholder="BS Computer Science" /><Field label="Field of study" name="fieldOfStudy" register={register} placeholder="Computer Science" /><Field label="Institution" name="institution" register={register} placeholder="University or school" /><Field label="Graduation year" name="graduationYear" register={register} placeholder="2024" type="number" /></>}
          {step === 4 && <><Field label="Preferred location" name="preferredLocation" register={register} placeholder="Remote, Lahore, or anywhere" /><label className="block space-y-1.5"><span className="text-sm font-semibold text-slate-700">Preferred work mode</span><select className={textInput} {...register("preferredType")}><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="on-site">On-site</option></select></label><Field label="Employment types" name="employmentTypes" register={register} placeholder="Full-time, Contract" hint="Separate options with commas." /><Field label="Target experience level" name="preferredExperienceLevel" register={register} placeholder="Mid-level" /><Field label="Expected annual salary" name="expectedSalary" register={register} type="number" placeholder="Optional" /><Field label="Currency" name="salaryCurrency" register={register} placeholder="USD" /></>}
          {step === 5 && <div className="space-y-5 sm:col-span-2">{[["About", ["fullName", "phone", "country", "city"]], ["Career", ["title", "yearsExperience", "careerLevel", "desiredTitles"]], ["Skills", ["skills", "programmingLanguages", "frameworks", "tools"]], ["Preferences", ["preferredType", "preferredLocation", "employmentTypes"]]].map(([heading, names]) => <div key={heading} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5"><h3 className="text-sm font-bold text-slate-900">{heading}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{names.map((name) => <p key={name} className="text-sm text-slate-600"><span className="font-medium capitalize text-slate-800">{name.replace(/([A-Z])/g, " $1")}: </span>{getValues(name) || "Not added"}</p>)}</div></div>)}</div>}
        </div>
        <div className="mt-9 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-between"><button type="button" onClick={() => save(false)} disabled={saving} className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Save progress</button><div className="flex gap-3"><button type="button" onClick={() => setStep((value) => Math.max(value - 1, 0))} disabled={step === 0 || saving} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><ArrowLeft size={16} />Back</button>{step < steps.length - 1 ? <button type="button" onClick={next} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700">Continue<ArrowRight size={16} /></button> : <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-60">{saving ? "Saving…" : "Save profile"}<Check size={16} /></button>}</div></div>
      </form>
    </section>
    </div>
  </div>;
}

export function OnboardingForm() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);
  if (loading || !user) return <div className="mx-auto max-w-4xl rounded-3xl bg-white p-12"><LoadingState label="Loading your profile…" /></div>;
  return <ProfileWizard key={user._id} user={user} />;
}
