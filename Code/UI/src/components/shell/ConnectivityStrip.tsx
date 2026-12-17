import type { ConnLink, ConnNode, Connectivity } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';

/** Artwork for each node kind. A kind without supplied artwork falls back to an icon tile. */
function NodeArt({ node }: { node: ConnNode }) {
  if (node.kind === 'pc') return <img className="conn-art" src="/connectivity/this-pc.svg" alt="" width={64} height={64} />;
  if (node.kind === 'cloud') return <img className="conn-art" src="/connectivity/cloud.svg" alt="" width={80} height={64} />;
  if (node.kind === 'plc') return <img className="conn-art" src="/connectivity/logo-plc.svg" alt="" width={80} height={64} />;
  return <span className="conn-art conn-art-ic"><Icon name="server" size={20} /></span>;
}

/** One device, icon only. The border colour is the status (green connected, red not connected). */
function Node({ node }: { node: ConnNode }) {
  const text = `${node.name}: ${node.status === 'online' ? 'connected' : 'not connected'}`;
  return (
    <div className={`conn-node ${node.status}`} role="listitem" aria-label={text} title={text}>
      <NodeArt node={node} />
      {node.status === 'offline' && <span className="conn-dot" aria-hidden="true" />}
    </div>
  );
}

/** The path between two devices. The round-trip time sits on the path, not on the devices. */
function Link({ link }: { link: ConnLink }) {
  const label = link.status === 'online' && link.label ? link.label : link.status === 'online' && link.latencyMs !== null ? `${link.latencyMs} ms` : 'No reply';
  return (
    <div className={`conn-link ${link.status}`} role="listitem" aria-label={`Link ${link.from} to ${link.to}: ${label}`}>
      <span className="conn-ms">{label}</span>
      <span className="conn-line" />
    </div>
  );
}

/**
 * Compact connectivity chain in the landing page footer.
 * Presentational: pass the snapshot from the backend heartbeat hook (see lib/types.ts `Connectivity`).
 */
export function ConnectivityStrip({ data }: { data: Connectivity }) {
  return (
    <div className="conn">
      <div className="conn-strip" role="list" aria-label="Connectivity">
        {data.nodes.map((n, i) => {
          const link = data.links.find(l => l.from === n.id);
          return (
            <div key={n.id} style={{ display: 'contents' }}>
              <Node node={n} />
              {i < data.nodes.length - 1 && link && <Link link={link} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
