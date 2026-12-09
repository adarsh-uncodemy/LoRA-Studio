import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";

export const Status = ({ s }) => <span className={`badge ${s}`}>{s}</span>;

export default function Jobs() {
  const [jobs, setJobs] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = () =>
      api("/jobs").then((d) => alive && setJobs(d.jobs)).catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, 4000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  return (
    <>
      <div className="row between">
        <h2>Training jobs</h2>
        <Link className="btn" to="/jobs/new">+ New fine-tune</Link>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card">
        <table>
          <thead><tr><th>Name</th><th>Base model</th><th>Dataset</th><th>Status</th><th>Progress</th><th>Created</th></tr></thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j._id}>
                <td><Link to={`/jobs/${j._id}`}>{j.name}</Link></td>
                <td className="small">{j.baseModel.split("/").pop()}</td>
                <td>{j.dataset?.name || "—"}</td>
                <td><Status s={j.status} /></td>
                <td>{j.maxSteps ? `${j.step}/${j.maxSteps}` : "—"}</td>
                <td className="small">{new Date(j.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {!jobs.length && <tr><td colSpan={6} className="muted">No jobs yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
