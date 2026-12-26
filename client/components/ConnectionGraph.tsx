import { useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import type { ScandalGraphLink, ScandalGraphNode } from '@shared/api';

interface Node {
  x?: number;
  y?: number;
  id: string;
  name: string;
  val: number;
  type: 'politician' | 'company' | 'external' | 'case' | 'event' | 'account' | 'contract' | 'property';
}

interface Link {
  source: string;
  target: string;
  label: string;
  kind?: string;
}

interface ConnectionGraphProps {
  envolvidos: Array<{
    nome: string;
    tipo: "pessoa" | "empresa" | "orgao";
    papel: string;
  }>;
  tituloCaso: string;
  graphData?: {
    nodes: ScandalGraphNode[];
    links: ScandalGraphLink[];
  };
  highlightFinance?: boolean;
  focusNodeId?: string | null;
}

export function ConnectionGraph({ envolvidos, tituloCaso, graphData, highlightFinance = false, focusNodeId = null }: ConnectionGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<any>(null);
  const [containerWidth, setContainerWidth] = useState(320);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const nextWidth = Math.max(260, Math.floor(el.clientWidth));
      setContainerWidth((prev) => (prev === nextWidth ? prev : nextWidth));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const graphHeight = containerWidth < 640 ? 280 : 350;

  const nodes: Node[] = useMemo<Node[]>(() => (graphData?.nodes
    ? graphData.nodes.map<Node>((node) => ({
        id: node.id,
        name: node.label,
        val: node.size,
        type:
          node.kind === 'case'
            ? 'case'
            : node.kind === 'empresa'
              ? 'company'
              : node.kind === 'evento'
                ? 'event'
                : node.kind === 'conta'
                  ? 'account'
                  : node.kind === 'contrato'
                    ? 'contract'
                    : node.kind === 'imovel'
                      ? 'property'
                      : node.kind === 'pessoa'
                        ? 'politician'
                        : 'external',
      }))
    : [
        { id: 'case-root', name: tituloCaso, val: 20, type: 'case' },
        ...envolvidos.map<Node>(e => ({
          id: e.nome,
          name: e.nome,
          val: 10,
          type: e.tipo === 'empresa' ? 'company' : e.tipo === 'pessoa' ? 'politician' : 'external' as const
        }))
      ]), [graphData?.nodes, envolvidos, tituloCaso]);

  const links: Link[] = useMemo(() => (graphData?.links
    ? graphData.links.map((link) => ({
        source: link.source,
        target: link.target,
        label: link.label,
        kind: link.kind,
      }))
    : envolvidos.map(e => ({
        source: 'case-root',
        target: e.nome,
        label: e.papel
      }))), [graphData?.links, envolvidos]);

  const highDensityMode = nodes.length > 220 || links.length > 380;

  const data = { nodes, links };

  useEffect(() => {
    if (!focusNodeId || !graphRef.current) {
      return;
    }

    const node = nodes.find((item) => item.id === focusNodeId);
    if (!node || typeof node.x !== 'number' || typeof node.y !== 'number') {
      return;
    }

    graphRef.current.centerAt(node.x, node.y, 500);
    graphRef.current.zoom(2.2, 500);
  }, [focusNodeId, nodes]);

  const legendItems = graphData
    ? [
        { label: 'Caso', color: '#e11d48' },
        { label: 'Pessoa', color: '#3b82f6' },
        { label: 'Empresa', color: '#f59e0b' },
        { label: 'Órgão / Evento', color: '#94a3b8' },
        { label: 'Conta / Contrato / Imóvel', color: '#22c55e' },
      ]
    : [
        { label: 'Caso', color: '#e11d48' },
        { label: 'Pessoa', color: '#3b82f6' },
        { label: 'Empresa', color: '#f59e0b' },
      ];

  return (
    <div ref={containerRef} className="flex w-full flex-col overflow-hidden rounded-xl border border-border/40 bg-slate-950/50">
      <div className="w-full overflow-hidden">
        <ForceGraph2D
          ref={graphRef}
          graphData={data}
          width={containerWidth}
          height={graphHeight}
        nodeLabel="name"
        nodeColor={node => {
          const n = node as Node;
          if (n.type === 'case') return '#e11d48'; // rose-600
          if (n.type === 'politician') return '#3b82f6'; // blue-500
          if (n.type === 'company') return '#f59e0b'; // amber-500
          if (n.type === 'event') return '#64748b';
          if (n.type === 'account') return '#22c55e';
          if (n.type === 'contract') return '#14b8a6';
          if (n.type === 'property') return '#a855f7';
          return '#94a3b8'; // slate-400
        }}
        linkColor={(link) => {
          const relationKind = (link as Link).kind;
          if (highlightFinance && relationKind !== 'financa') {
            return 'rgba(255, 255, 255, 0.06)';
          }

          const source = typeof link.source === 'object' ? (link.source as Node).type : null;
          const target = typeof link.target === 'object' ? (link.target as Node).type : null;
          if (source === 'case' || target === 'case') return 'rgba(244, 63, 94, 0.32)';
          if (source === 'company' || target === 'company') return 'rgba(245, 158, 11, 0.28)';
          if (source === 'account' || target === 'account') return 'rgba(34, 197, 94, 0.28)';
          return 'rgba(255, 255, 255, 0.2)';
        }}
        linkDirectionalParticles={highDensityMode ? 0 : 2}
        linkDirectionalParticleSpeed={highDensityMode ? 0 : 0.005}
        nodeCanvasObject={(node, ctx, globalScale) => {
          const n = node as Node;
          const label = n.name;
          const fontSize = 12 / globalScale;
          ctx.font = `${fontSize}px Inter`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff';
          
          // Desenhar círculo do nó
          const r = Math.sqrt(n.val || 1) * 2;
          ctx.beginPath();
          ctx.arc(n.x || 0, n.y || 0, r, 0, 2 * Math.PI, false);
          ctx.fillStyle = n.type === 'case' ? '#e11d48' : n.type === 'politician' ? '#3b82f6' : '#f59e0b';
          if (n.type === 'event') ctx.fillStyle = '#64748b';
          if (n.type === 'account') ctx.fillStyle = '#22c55e';
          if (n.type === 'contract') ctx.fillStyle = '#14b8a6';
          if (n.type === 'property') ctx.fillStyle = '#a855f7';
          ctx.fill();

          // Em modo denso, ocultamos labels para reduzir custo de render.
          if (!highDensityMode) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.fillText(label, n.x || 0, (n.y || 0) + r + fontSize);
          }
        }}
      />
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 border-t border-border/20 bg-black/20 p-3 text-xs">
        {legendItems.map((item) => (
          <div key={item.label} className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }}></span> {item.label}</div>
        ))}
      </div>
    </div>
  );
}
