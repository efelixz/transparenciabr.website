import { useEffect, useRef } from 'react';
import ForceGraph2D from 'react-force-graph-2d';

interface Node {
  id: string;
  name: string;
  val: number;
  type: 'politician' | 'company' | 'external' | 'case';
}

interface Link {
  source: string;
  target: string;
  label: string;
}

interface ConnectionGraphProps {
  envolvidos: Array<{
    nome: string;
    tipo: "pessoa" | "empresa" | "orgao";
    papel: string;
  }>;
  tituloCaso: string;
}

export function ConnectionGraph({ envolvidos, tituloCaso }: ConnectionGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const nodes: Node[] = [
    { id: 'case-root', name: tituloCaso, val: 20, type: 'case' },
    ...envolvidos.map(e => ({
      id: e.nome,
      name: e.nome,
      val: 10,
      type: e.tipo === 'empresa' ? 'company' : e.tipo === 'pessoa' ? 'politician' : 'external' as any
    }))
  ];

  const links: Link[] = envolvidos.map(e => ({
    source: 'case-root',
    target: e.nome,
    label: e.papel
  }));

  const data = { nodes, links };

  return (
    <div ref={containerRef} className="w-full h-[400px] bg-slate-950/50 rounded-xl border border-border/40 overflow-hidden">
      <ForceGraph2D
        graphData={data}
        width={containerRef.current?.clientWidth || 800}
        height={350}
        nodeLabel="name"
        nodeColor={node => {
          const n = node as Node;
          if (n.type === 'case') return '#e11d48'; // rose-600
          if (n.type === 'politician') return '#3b82f6'; // blue-500
          if (n.type === 'company') return '#f59e0b'; // amber-500
          return '#94a3b8'; // slate-400
        }}
        linkColor={() => 'rgba(255, 255, 255, 0.2)'}
        linkDirectionalParticles={2}
        linkDirectionalParticleSpeed={0.005}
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
          ctx.fill();

          // Desenhar label abaixo
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.fillText(label, n.x || 0, (n.y || 0) + r + fontSize);
        }}
      />
      <div className="p-3 flex gap-4 justify-center text-[10px] bg-black/20 border-t border-border/20">
        <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-600"></span> Caso</div>
        <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Político</div>
        <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500"></span> Empresa</div>
      </div>
    </div>
  );
}
