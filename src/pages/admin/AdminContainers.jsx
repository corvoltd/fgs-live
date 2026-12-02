import { useMemo, useState } from 'react'
import { useApp } from '../../lib/store.jsx'
import { Icon, Segmented, StatusBadge, Cell, Progress, Empty } from '../../components/ui.jsx'
import { ContainerModal, FinalizeModal } from '../../components/ContainerModals.jsx'
import { fdate, fmt } from '../../lib/util.js'

export default function AdminContainers() {
  const { model, can, db, alerts } = useApp()
  const [tab, setTab] = useState('all'), [customer, setCustomer] = useState('All'), [q, setQ] = useState('')
  const [edit, setEdit] = useState(null), [create, setCreate] = useState(false), [fin, setFin] = useState(null)
  const alertMap = useMemo(() => new Map(alerts.map((a) => [a.container.id, a])), [alerts])
  const custs = [...new Set(model.containerRows.map((c) => c.customer))]
  const list = model.containerRows.filter((c) => (tab === 'all' || (tab === 'loaded') === (c.status === 'loaded')) && (customer === 'All' || c.customer === customer) && (!q || (c.code + c.customer + (c.container_no || '')).toLowerCase().includes(q.toLowerCase())))
  const manage = can('container.manage'), finalize = can('container.finalize')
  const toggleDone = (c) => db.update('containers', c.id, { status: c.status === 'done' ? 'planned' : 'done' }, `${c.code}: ${c.status === 'done' ? 'back to Planned' : 'Plan Done'}`)
  const revert = (c) => { if (window.confirm(`Revert ${c.code} to "Plan Done"? The final loading date will be cleared.`)) db.update('containers', c.id, { status: 'done' }, `${c.code} reverted`) }
  const del = (c) => { if (window.confirm(`Delete container ${c.code} and all its planned quantities?`)) db.remove('containers', c.id, 'Container deleted') }
  const dateSet = (c, k) => (v) => db.update('containers', c.id, { [k]: v }, 'Date saved')
  return (
    <>
      <div className="page-head">
        <div><h1>Containers</h1><p>Status, expected / actual dates and final loading. Final loading date turns a container into <b>Loaded</b> on every screen.</p></div>
        {manage && <button className="btn primary" onClick={() => setCreate(true)}><Icon name="plus" size={16} />New container</button>}
      </div>
      <div className="toolbar">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'Pending' }, { value: 'loaded', label: 'Loaded' }]} />
        <select className="select" value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="All">All customers</option>{custs.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="search"><Icon name="search" size={15} /><input className="input" placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="card flush">
        <div className="tbl-wrap tall">
          <table className="tbl">
            <thead><tr><th className="l">Container</th><th className="l">Customer</th><th>Type</th><th>Status</th><th>Expected date</th><th>Actual date</th><th>Final date</th><th>Pcs</th><th>CBM / util.</th><th className="l">Actions</th></tr></thead>
            <tbody>
              {list.map((c) => {
                const a = alertMap.get(c.id), loaded = c.status === 'loaded'
                return (
                  <tr key={c.id}>
                    <td><b>{c.code}</b>{c.container_no && <div className="sm-note">{c.container_no}</div>}{a && <div><span className={'tag ' + (a.kind === 'tomorrow' ? 'warn' : 'err')}><Icon name="bell" size={11} /> {a.kind === 'tomorrow' ? 'Prepare tomorrow' : a.kind === 'today' ? 'Loading today' : 'Overdue'}</span></div>}</td>
                    <td>{c.customer}</td><td className="c"><span className="tag">{c.type_code}</span></td><td className="c"><StatusBadge status={c.status} /></td>
                    <td><Cell type="date" value={c.expected_load_date} readOnly={!manage} onCommit={dateSet(c, 'expected_load_date')} w={140} /></td>
                    <td><Cell type="date" value={c.actual_load_date} readOnly={!manage || loaded} onCommit={dateSet(c, 'actual_load_date')} w={140} /></td>
                    <td className="c">{c.final_load_date ? <b style={{ color: 'var(--ok)' }}>{fdate(c.final_load_date)}</b> : <span className="muted">-</span>}</td>
                    <td className="n">{fmt(c.qty)}</td>
                    <td style={{ minWidth: 130 }}><div className="row" style={{ gap: 6 }}><span>{c.cbm.toFixed(1)}</span><span className="grow" /><b>{Math.round(c.util)}%</b></div><Progress value={c.util} /></td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        {manage && !loaded && <button className="btn sm" onClick={() => toggleDone(c)} title="Mark the loading plan as finished"><Icon name="check" size={14} />{c.status === 'done' ? 'Undo done' : 'Plan done'}</button>}
                        {finalize && !loaded && <button className="btn sm good" onClick={() => setFin(c)}><Icon name="flag" size={14} />Set final date</button>}
                        {finalize && loaded && <button className="btn sm" onClick={() => revert(c)}><Icon name="undo" size={14} />Revert</button>}
                        {manage && <button className="btn sm icon ghost" onClick={() => setEdit(c)} title="Edit"><Icon name="edit" size={15} /></button>}
                        {can('container.delete') && <button className="btn sm icon ghost danger" onClick={() => del(c)} title="Delete"><Icon name="trash" size={15} /></button>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!list.length && <Empty icon="container" title="No containers">Nothing matches the filter.</Empty>}
        </div>
      </div>
      <ContainerModal open={create} onClose={() => setCreate(false)} container={null} />
      <ContainerModal open={!!edit} onClose={() => setEdit(null)} container={edit ? model.containerRows.find((c) => c.id === edit.id) || edit : null} />
      <FinalizeModal open={!!fin} onClose={() => setFin(null)} container={fin ? model.containerRows.find((c) => c.id === fin.id) || fin : null} />
    </>
  )
}
