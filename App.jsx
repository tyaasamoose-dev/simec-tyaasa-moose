import React, { useEffect, useMemo, useState } from "react";
import { getFirebaseServices } from "./firebaseClient";
import { companies, departmentsByCompany, default5S, statuses, priorities, riskLevels, categories } from "./seed";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where
} from "firebase/firestore";
import {
  getDownloadURL,
  ref,
  uploadBytes
} from "firebase/storage";

const today = () => new Date().toISOString().slice(0, 10);
const money = (n) => Number(n || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const pct = (n) => `${Math.round(Number(n || 0))}%`;

function useFirebase() {
  const [state, setState] = useState({ loading: true, error: "", services: null });

  useEffect(() => {
    getFirebaseServices()
      .then((services) => setState({ loading: false, error: "", services }))
      .catch((error) => setState({ loading: false, error: error.message, services: null }));
  }, []);

  return state;
}

function download(filename, content, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function csv(rows) {
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  return rows.map((row) => row.map(esc).join(",")).join("\n");
}

function Badge({ children, tone = "neutral" }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

function Login({ auth, configError }) {
  const [email, setEmail] = useState("moises@simec.com");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");

  async function submit(e) {
    e.preventDefault();
    setErr("");
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      setErr("No se pudo iniciar sesión. Verifica correo, contraseña y Authentication en Firebase.");
    }
  }

  return (
    <main className="login">
      <section className="loginCard">
        <div className="logoMark">SIMEC</div>
        <h1>Sistema Integral de Mejora Continua</h1>
        <p>TYAASA / MOOSE · Gantt · Minutas · Recorridos 5S · Reportes</p>

        {configError && <div className="alert danger">{configError}</div>}

        <form onSubmit={submit} className="form">
          <label>Correo</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="moises@simec.com" />
          <label>Contraseña</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Contraseña de Firebase" />
          <button className="primary">Entrar a SIMEC</button>
          {err && <div className="alert danger">{err}</div>}
        </form>

        <div className="hint">
          Usuarios base: <b>moises@simec.com</b> y <b>direccion@simec.com</b>.
        </div>
      </section>
    </main>
  );
}

function Header({ user, role, onLogout }) {
  return (
    <header className="topbar">
      <div>
        <div className="brand">SIMEC</div>
        <small>Sistema Integral de Mejora Continua</small>
      </div>
      <div className="userBox">
        <span>{user?.email}</span>
        <Badge tone={role === "admin" ? "success" : "info"}>{role === "admin" ? "Administrador" : "Dirección"}</Badge>
        <button className="ghost" onClick={onLogout}>Salir</button>
      </div>
    </header>
  );
}

function Dashboard({ tasks, audits, walks, setTab }) {
  const active = tasks.filter((t) => t.status !== "Cerrado" && t.status !== "Cancelado");
  const overdue = active.filter((t) => t.dueDate && t.dueDate < today());
  const critical = active.filter((t) => t.risk === "Crítico" || t.priority === "Crítica");
  const investments = active.filter((t) => t.category === "Inversión").reduce((a, b) => a + Number(b.cost || 0), 0);
  const avg5s = audits.length ? audits.reduce((a, b) => a + Number(b.score || 0), 0) / audits.length : 0;

  const deptScores = audits.reduce((acc, a) => {
    const key = `${a.company} · ${a.department}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(Number(a.score || 0));
    return acc;
  }, {});
  const ranking = Object.entries(deptScores)
    .map(([k, vals]) => ({ name: k, score: vals.reduce((a,b)=>a+b,0)/vals.length }))
    .sort((a,b)=>b.score-a.score);

  return (
    <div className="grid">
      <section className="hero">
        <div>
          <h1>Panel ejecutivo de mejora continua</h1>
          <p>Control de pendientes, riesgos, inversiones, recorridos, minutas y 5S en tiempo real.</p>
        </div>
        <button className="primary" onClick={() => setTab("gantt")}>Ver Gantt</button>
      </section>

      <div className="kpis">
        <Kpi label="Pendientes activos" value={active.length} tone="blue" />
        <Kpi label="Vencidos" value={overdue.length} tone="red" />
        <Kpi label="Críticos" value={critical.length} tone="orange" />
        <Kpi label="Inversión pendiente" value={money(investments)} tone="green" />
        <Kpi label="Promedio 5S" value={pct(avg5s)} tone="blue" />
        <Kpi label="Recorridos" value={walks.length} tone="green" />
      </div>

      <section className="card">
        <div className="cardTitle">
          <h2>Riesgos y pendientes críticos</h2>
          <button className="ghost" onClick={() => exportTasks(tasks)}>Descargar CSV</button>
        </div>
        <Table rows={critical.slice(0, 8)} />
      </section>

      <section className="card">
        <div className="cardTitle">
          <h2>Ranking 5S por departamento</h2>
          <button className="ghost" onClick={() => exportAudits(audits)}>Descargar 5S</button>
        </div>
        <div className="ranking">
          {ranking.length === 0 && <p className="empty">Aún no hay evaluaciones 5S.</p>}
          {ranking.slice(0, 10).map((r, i) => (
            <div className="rankItem" key={r.name}>
              <b>{i + 1}. {r.name}</b>
              <div className="bar"><span style={{ width: `${Math.min(100, r.score)}%` }} /></div>
              <strong>{pct(r.score)}</strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Kpi({ label, value, tone }) {
  return <div className={`kpi ${tone}`}><span>{label}</span><strong>{value}</strong></div>;
}

function Table({ rows }) {
  if (!rows.length) return <p className="empty">Sin registros por mostrar.</p>;
  return (
    <div className="tableWrap">
      <table>
        <thead>
          <tr><th>Actividad</th><th>Empresa</th><th>Depto.</th><th>Responsable</th><th>Fecha</th><th>Avance</th><th>Riesgo</th></tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td><b>{t.title}</b><br/><small>{t.category}</small></td>
              <td>{t.company}</td>
              <td>{t.department}</td>
              <td>{t.owner}</td>
              <td>{t.dueDate}</td>
              <td>{pct(t.progress)}</td>
              <td><Badge tone={t.risk === "Crítico" ? "danger" : t.risk === "Alto" ? "warning" : "neutral"}>{t.risk}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Gantt({ db, role, tasks }) {
  const isAdmin = role === "admin";
  const [form, setForm] = useState({
    title: "", company: "TYAASA", department: "Dirección", category: "Pendiente",
    owner: "Moisés", startDate: today(), dueDate: today(), progress: 0,
    priority: "Media", risk: "Bajo", status: "Nuevo", cost: "", comments: ""
  });

  useEffect(() => {
    setForm((f) => ({ ...f, department: departmentsByCompany[f.company][0] }));
  }, [form.company]);

  async function save(e) {
    e.preventDefault();
    await addDoc(collection(db, "tasks"), { ...form, progress: Number(form.progress), cost: Number(form.cost || 0), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    setForm((f) => ({ ...f, title: "", comments: "", cost: "", progress: 0 }));
  }

  const sorted = [...tasks].sort((a,b)=>(a.dueDate || "").localeCompare(b.dueDate || ""));
  return (
    <div className="grid">
      <section className="card">
        <div className="cardTitle">
          <h2>Gantt / Planeador de seguimiento</h2>
          <button className="ghost" onClick={() => exportTasks(tasks)}>Descargar Gantt CSV</button>
        </div>

        {isAdmin && (
          <form className="taskForm" onSubmit={save}>
            <input required placeholder="Actividad / acuerdo / riesgo" value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})}/>
            <select value={form.company} onChange={(e)=>setForm({...form,company:e.target.value})}>{companies.map(c=><option key={c}>{c}</option>)}</select>
            <select value={form.department} onChange={(e)=>setForm({...form,department:e.target.value})}>{departmentsByCompany[form.company].map(d=><option key={d}>{d}</option>)}</select>
            <select value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select>
            <input placeholder="Responsable" value={form.owner} onChange={(e)=>setForm({...form,owner:e.target.value})}/>
            <input type="date" value={form.startDate} onChange={(e)=>setForm({...form,startDate:e.target.value})}/>
            <input type="date" value={form.dueDate} onChange={(e)=>setForm({...form,dueDate:e.target.value})}/>
            <input type="number" min="0" max="100" placeholder="% avance" value={form.progress} onChange={(e)=>setForm({...form,progress:e.target.value})}/>
            <select value={form.priority} onChange={(e)=>setForm({...form,priority:e.target.value})}>{priorities.map(p=><option key={p}>{p}</option>)}</select>
            <select value={form.risk} onChange={(e)=>setForm({...form,risk:e.target.value})}>{riskLevels.map(r=><option key={r}>{r}</option>)}</select>
            <select value={form.status} onChange={(e)=>setForm({...form,status:e.target.value})}>{statuses.map(s=><option key={s}>{s}</option>)}</select>
            <input type="number" placeholder="Inversión estimada" value={form.cost} onChange={(e)=>setForm({...form,cost:e.target.value})}/>
            <textarea placeholder="Comentarios" value={form.comments} onChange={(e)=>setForm({...form,comments:e.target.value})}/>
            <button className="primary">Crear registro</button>
          </form>
        )}

        <div className="ganttList">
          {sorted.length === 0 && <p className="empty">Aún no hay actividades.</p>}
          {sorted.map((t) => <GanttItem key={t.id} t={t} db={db} isAdmin={isAdmin}/>)}
        </div>
      </section>
    </div>
  );
}

function GanttItem({ t, db, isAdmin }) {
  const progress = Number(t.progress || 0);
  const overdue = t.dueDate && t.dueDate < today() && t.status !== "Cerrado";
  async function patch(data) {
    await updateDoc(doc(db, "tasks", t.id), { ...data, updatedAt: serverTimestamp() });
  }
  return (
    <div className={`ganttItem ${overdue ? "isOverdue" : ""}`}>
      <div className="ganttMeta">
        <b>{t.title}</b>
        <small>{t.company} · {t.department} · {t.category}</small>
        <small>Responsable: {t.owner} · Compromiso: {t.dueDate}</small>
      </div>
      <div className="ganttBar"><span style={{ width: `${Math.min(100, progress)}%` }}>{pct(progress)}</span></div>
      <div className="ganttActions">
        <Badge tone={overdue ? "danger" : "neutral"}>{overdue ? "Vencido" : t.status}</Badge>
        <Badge tone={t.priority === "Crítica" ? "danger" : t.priority === "Alta" ? "warning" : "neutral"}>{t.priority}</Badge>
        {isAdmin && (
          <>
            <input type="number" min="0" max="100" defaultValue={progress} onBlur={(e)=>patch({progress:Number(e.target.value)})}/>
            <select defaultValue={t.status} onChange={(e)=>patch({status:e.target.value})}>{statuses.map(s=><option key={s}>{s}</option>)}</select>
          </>
        )}
      </div>
    </div>
  );
}

function Minutes({ db, role, meetings }) {
  const [form, setForm] = useState({ title: "", company: "TYAASA", date: today(), participants: "", agreements: "", owner: "Moisés", dueDate: today() });
  async function save(e) {
    e.preventDefault();
    await addDoc(collection(db, "meetings"), { ...form, createdAt: serverTimestamp() });
    if (form.agreements) {
      await addDoc(collection(db, "tasks"), {
        title: form.agreements,
        company: form.company,
        department: "Dirección",
        category: "Acuerdo",
        owner: form.owner,
        startDate: form.date,
        dueDate: form.dueDate,
        progress: 0,
        priority: "Alta",
        risk: "Medio",
        status: "Nuevo",
        cost: 0,
        comments: `Minuta: ${form.title}`,
        createdAt: serverTimestamp()
      });
    }
    setForm({ title: "", company: "TYAASA", date: today(), participants: "", agreements: "", owner: "Moisés", dueDate: today() });
  }
  return (
    <section className="card">
      <div className="cardTitle"><h2>Minutas y acuerdos</h2></div>
      {role === "admin" && (
        <form className="taskForm" onSubmit={save}>
          <input required placeholder="Tema de reunión" value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})}/>
          <select value={form.company} onChange={(e)=>setForm({...form,company:e.target.value})}>{companies.map(c=><option key={c}>{c}</option>)}</select>
          <input type="date" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})}/>
          <input placeholder="Participantes" value={form.participants} onChange={(e)=>setForm({...form,participants:e.target.value})}/>
          <textarea required placeholder="Acuerdos tomados" value={form.agreements} onChange={(e)=>setForm({...form,agreements:e.target.value})}/>
          <input placeholder="Responsable" value={form.owner} onChange={(e)=>setForm({...form,owner:e.target.value})}/>
          <input type="date" value={form.dueDate} onChange={(e)=>setForm({...form,dueDate:e.target.value})}/>
          <button className="primary">Guardar minuta y crear acuerdo</button>
        </form>
      )}
      <div className="cards">
        {meetings.map(m=><article className="miniCard" key={m.id}><b>{m.title}</b><small>{m.date} · {m.company}</small><p>{m.agreements}</p></article>)}
      </div>
    </section>
  );
}

function Walkthroughs({ db, storage, role, walks }) {
  const [form, setForm] = useState({ company: "TYAASA", department: "Dirección", area: "", finding: "", action: "", owner: "Moisés", dueDate: today(), beforeFile: null, afterFile: null, comments: "" });
  useEffect(()=>{ setForm((f)=>({...f, department: departmentsByCompany[f.company][0]})); }, [form.company]);

  async function uploadFile(file, folder) {
    if (!file) return "";
    const path = `${folder}/${Date.now()}-${file.name}`;
    const fileRef = ref(storage, path);
    await uploadBytes(fileRef, file);
    return await getDownloadURL(fileRef);
  }

  async function save(e) {
    e.preventDefault();
    const beforeUrl = await uploadFile(form.beforeFile, "walkthroughs/before");
    const afterUrl = await uploadFile(form.afterFile, "walkthroughs/after");
    await addDoc(collection(db, "walkthroughs"), {
      ...form, beforeFile: "", afterFile: "", beforeUrl, afterUrl, date: today(), createdAt: serverTimestamp()
    });
    await addDoc(collection(db, "tasks"), {
      title: form.finding,
      company: form.company,
      department: form.department,
      category: "Hallazgo 5S",
      owner: form.owner,
      startDate: today(),
      dueDate: form.dueDate,
      progress: afterUrl ? 100 : 0,
      priority: "Alta",
      risk: "Alto",
      status: afterUrl ? "Cerrado" : "Nuevo",
      cost: 0,
      comments: form.action,
      createdAt: serverTimestamp()
    });
    setForm({ company: "TYAASA", department: "Dirección", area: "", finding: "", action: "", owner: "Moisés", dueDate: today(), beforeFile: null, afterFile: null, comments: "" });
  }

  return (
    <section className="card">
      <div className="cardTitle"><h2>Recorridos diarios y evidencia antes/después</h2></div>
      {role === "admin" && (
        <form className="taskForm" onSubmit={save}>
          <select value={form.company} onChange={(e)=>setForm({...form,company:e.target.value})}>{companies.map(c=><option key={c}>{c}</option>)}</select>
          <select value={form.department} onChange={(e)=>setForm({...form,department:e.target.value})}>{departmentsByCompany[form.company].map(d=><option key={d}>{d}</option>)}</select>
          <input required placeholder="Área específica" value={form.area} onChange={(e)=>setForm({...form,area:e.target.value})}/>
          <textarea required placeholder="Hallazgo detectado" value={form.finding} onChange={(e)=>setForm({...form,finding:e.target.value})}/>
          <textarea placeholder="Acción correctiva" value={form.action} onChange={(e)=>setForm({...form,action:e.target.value})}/>
          <input placeholder="Responsable" value={form.owner} onChange={(e)=>setForm({...form,owner:e.target.value})}/>
          <input type="date" value={form.dueDate} onChange={(e)=>setForm({...form,dueDate:e.target.value})}/>
          <label>Foto antes</label><input type="file" accept="image/*" capture="environment" onChange={(e)=>setForm({...form,beforeFile:e.target.files?.[0]})}/>
          <label>Foto después</label><input type="file" accept="image/*" capture="environment" onChange={(e)=>setForm({...form,afterFile:e.target.files?.[0]})}/>
          <textarea placeholder="Comentarios" value={form.comments} onChange={(e)=>setForm({...form,comments:e.target.value})}/>
          <button className="primary">Guardar recorrido</button>
        </form>
      )}
      <div className="photoGrid">
        {walks.map(w=>(
          <article className="photoCard" key={w.id}>
            <b>{w.company} · {w.department}</b><small>{w.area} · {w.date}</small>
            <p>{w.finding}</p>
            <div className="photos">
              {w.beforeUrl ? <img src={w.beforeUrl} alt="Antes"/> : <div className="photoEmpty">Antes</div>}
              {w.afterUrl ? <img src={w.afterUrl} alt="Después"/> : <div className="photoEmpty">Después</div>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function FiveS({ db, role, audits }) {
  const [company, setCompany] = useState("TYAASA");
  const [department, setDepartment] = useState("Dirección");
  const [answers, setAnswers] = useState({});
  const [comments, setComments] = useState("");
  useEffect(()=>{ setDepartment(departmentsByCompany[company][0]); }, [company]);

  const score = useMemo(() => {
    const vals = default5S.flatMap(s => s.questions.map((_, i) => Number(answers[`${s.key}-${i}`] ?? 0)));
    if (!vals.length) return 0;
    return (vals.reduce((a,b)=>a+b,0) / (vals.length * 5)) * 100;
  }, [answers]);

  async function save(e) {
    e.preventDefault();
    await addDoc(collection(db, "fiveSAudits"), { company, department, answers, comments, score: Math.round(score), date: today(), createdAt: serverTimestamp() });
    setAnswers({});
    setComments("");
  }

  return (
    <section className="card">
      <div className="cardTitle">
        <h2>Evaluación 5S</h2>
        <button className="ghost" onClick={()=>exportAudits(audits)}>Descargar evaluaciones</button>
      </div>
      {role === "admin" && (
        <form onSubmit={save} className="audit">
          <div className="auditTop">
            <select value={company} onChange={(e)=>setCompany(e.target.value)}>{companies.map(c=><option key={c}>{c}</option>)}</select>
            <select value={department} onChange={(e)=>setDepartment(e.target.value)}>{departmentsByCompany[company].map(d=><option key={d}>{d}</option>)}</select>
            <div className="scoreBox">{pct(score)}</div>
          </div>
          {default5S.map(s=>(
            <div className="auditSection" key={s.key}>
              <h3>{s.label}</h3>
              {s.questions.map((q,i)=>(
                <label className="question" key={q}>
                  <span>{q}</span>
                  <select value={answers[`${s.key}-${i}`] ?? 0} onChange={(e)=>setAnswers({...answers,[`${s.key}-${i}`]:e.target.value})}>
                    {[0,1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              ))}
            </div>
          ))}
          <textarea placeholder="Diagnóstico / comentarios" value={comments} onChange={(e)=>setComments(e.target.value)}/>
          <button className="primary">Guardar evaluación 5S</button>
        </form>
      )}
      <div className="cards">
        {audits.map(a=><article className="miniCard" key={a.id}><b>{a.company} · {a.department}</b><small>{a.date}</small><h3>{pct(a.score)}</h3><p>{diagnosis(a.score)}</p></article>)}
      </div>
    </section>
  );
}

function diagnosis(score) {
  const s = Number(score || 0);
  if (s >= 90) return "Excelente. Mantener estándar y compartir buenas prácticas.";
  if (s >= 80) return "Bueno. Reforzar disciplina y mantener auditoría periódica.";
  if (s >= 70) return "Aceptable. Requiere plan de mejora puntual.";
  if (s >= 60) return "Riesgo. Necesita acciones correctivas y seguimiento semanal.";
  return "Crítico. Requiere intervención inmediata y evidencia de cierre.";
}

function Reports({ tasks, audits, walks, meetings }) {
  function exportExecutive() {
    const html = `
      <html><head><title>Reporte SIMEC</title><style>
      body{font-family:Arial;padding:30px;color:#14213d} h1{color:#0f2a44}.k{display:inline-block;border:1px solid #ddd;padding:12px;margin:6px;border-radius:12px}
      table{border-collapse:collapse;width:100%;margin-top:20px}td,th{border:1px solid #ddd;padding:8px}th{background:#f2f5f9}
      </style></head><body>
      <h1>Reporte Ejecutivo SIMEC</h1>
      <p>Generado: ${new Date().toLocaleString("es-MX")}</p>
      <div class="k">Pendientes: ${tasks.length}</div><div class="k">Evaluaciones 5S: ${audits.length}</div><div class="k">Recorridos: ${walks.length}</div><div class="k">Minutas: ${meetings.length}</div>
      <h2>Últimos pendientes</h2>
      <table><tr><th>Actividad</th><th>Empresa</th><th>Departamento</th><th>Responsable</th><th>Fecha</th><th>Estatus</th></tr>
      ${tasks.slice(0,30).map(t=>`<tr><td>${t.title}</td><td>${t.company}</td><td>${t.department}</td><td>${t.owner}</td><td>${t.dueDate}</td><td>${t.status}</td></tr>`).join("")}
      </table></body></html>`;
    download(`SIMEC_Reporte_Ejecutivo_${today()}.html`, html, "text/html;charset=utf-8");
  }
  return (
    <section className="card">
      <h2>Reportes descargables</h2>
      <div className="reportButtons">
        <button className="primary" onClick={() => exportTasks(tasks)}>Descargar Gantt / pendientes CSV</button>
        <button className="primary" onClick={() => exportAudits(audits)}>Descargar evaluación 5S CSV</button>
        <button className="primary" onClick={exportExecutive}>Descargar reporte ejecutivo HTML</button>
        <button className="ghost" onClick={() => window.print()}>Imprimir / guardar PDF</button>
      </div>
      <p className="hint">Para PDF: usa “Imprimir / guardar PDF” desde navegador. Para Excel: abre los CSV directamente en Excel.</p>
    </section>
  );
}

function exportTasks(tasks) {
  const rows = [["Actividad","Empresa","Departamento","Categoría","Responsable","Inicio","Compromiso","Avance","Prioridad","Riesgo","Estatus","Inversión","Comentarios"]];
  tasks.forEach(t => rows.push([t.title,t.company,t.department,t.category,t.owner,t.startDate,t.dueDate,t.progress,t.priority,t.risk,t.status,t.cost,t.comments]));
  download(`SIMEC_Gantt_${today()}.csv`, csv(rows));
}

function exportAudits(audits) {
  const rows = [["Fecha","Empresa","Departamento","Calificación","Diagnóstico","Comentarios"]];
  audits.forEach(a => rows.push([a.date,a.company,a.department,a.score,diagnosis(a.score),a.comments]));
  download(`SIMEC_5S_${today()}.csv`, csv(rows));
}

export default function App() {
  const { loading, error, services } = useFirebase();
  const [user, setUser] = useState(null);
  const [role, setRole] = useState("viewer");
  const [tab, setTab] = useState("dashboard");
  const [data, setData] = useState({ tasks: [], audits: [], walks: [], meetings: [] });

  useEffect(() => {
    if (!services) return;
    return onAuthStateChanged(services.auth, async (u) => {
      setUser(u);
      if (!u) return;
      const qs = query(collection(services.db, "users"), where("email", "==", u.email));
      const snap = await getDocs(qs);
      const userDoc = snap.docs[0]?.data();
      setRole(userDoc?.role || (u.email === "moises@simec.com" ? "admin" : "viewer"));
    });
  }, [services]);

  useEffect(() => {
    if (!services || !user) return;
    const unsub = [
      onSnapshot(collection(services.db, "tasks"), (s)=>setData(d=>({...d,tasks:s.docs.map(x=>({id:x.id,...x.data()}))}))),
      onSnapshot(collection(services.db, "fiveSAudits"), (s)=>setData(d=>({...d,audits:s.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>(b.date||"").localeCompare(a.date||""))}))),
      onSnapshot(collection(services.db, "walkthroughs"), (s)=>setData(d=>({...d,walks:s.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>(b.date||"").localeCompare(a.date||""))}))),
      onSnapshot(collection(services.db, "meetings"), (s)=>setData(d=>({...d,meetings:s.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>(b.date||"").localeCompare(a.date||""))})))
    ];
    return () => unsub.forEach(fn=>fn());
  }, [services, user]);

  if (loading) return <div className="loading"><div className="logoMark">SIMEC</div><p>Cargando configuración...</p></div>;
  if (error) return <Login auth={{}} configError={error} />;
  if (!user) return <Login auth={services.auth} />;

  const tabs = [
    ["dashboard", "Dashboard"],
    ["gantt", "Gantt"],
    ["minutes", "Minutas"],
    ["walks", "Recorridos"],
    ["5s", "5S"],
    ["reports", "Reportes"]
  ];

  return (
    <div className="app">
      <Header user={user} role={role} onLogout={() => signOut(services.auth)} />
      <nav className="tabs">
        {tabs.map(([id,label]) => <button key={id} className={tab === id ? "active" : ""} onClick={()=>setTab(id)}>{label}</button>)}
      </nav>
      <main className="content">
        {tab === "dashboard" && <Dashboard tasks={data.tasks} audits={data.audits} walks={data.walks} setTab={setTab} />}
        {tab === "gantt" && <Gantt db={services.db} role={role} tasks={data.tasks} />}
        {tab === "minutes" && <Minutes db={services.db} role={role} meetings={data.meetings} />}
        {tab === "walks" && <Walkthroughs db={services.db} storage={services.storage} role={role} walks={data.walks} />}
        {tab === "5s" && <FiveS db={services.db} role={role} audits={data.audits} />}
        {tab === "reports" && <Reports tasks={data.tasks} audits={data.audits} walks={data.walks} meetings={data.meetings} />}
      </main>
    </div>
  );
}
