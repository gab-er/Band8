import type { InspectionJobResponse } from "@/types";

type TechnicalDetailsTabProps = {
  job: InspectionJobResponse;
};

export function TechnicalDetailsTab({ job }: TechnicalDetailsTabProps) {
  return (
    <section className="panel">
      <p className="eyebrow">Technical details</p>
      <h2 className="section-title">Inspection evidence</h2>

      {job.report ? (
        <div className="report-grid">
          <article className="subpanel">
            <h3>Heuristic findings</h3>
            <pre className="json-block">
              {JSON.stringify(job.report.heuristics, null, 2)}
            </pre>
          </article>

          <article className="subpanel">
            <h3>TinyFish findings</h3>
            <pre className="json-block">
              {JSON.stringify(job.report.tinyfishFindings, null, 2)}
            </pre>
          </article>
        </div>
      ) : null}

      {job.geoResults?.length ? (
        <article className="subpanel">
          <h3>Geo inspection results</h3>
          <pre className="json-block">{JSON.stringify(job.geoResults, null, 2)}</pre>
        </article>
      ) : null}

      {job.flowAnalysis ? (
        <article className="subpanel">
          <h3>Flow analysis</h3>
          <pre className="json-block">{JSON.stringify(job.flowAnalysis, null, 2)}</pre>
        </article>
      ) : null}
    </section>
  );
}
