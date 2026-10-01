"use client";

import { useEffect, useRef } from "react";
import cytoscape, { Core } from "cytoscape";

const TransactionGraph = () => {
  const graphRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);

  useEffect(() => {
    const container = graphRef.current;

    if (!container) return;

    const cy = cytoscape({
      container,

      elements: [
        // NODES
        {
          data: {
            id: "victim",
            label: "VICTIM\n•••• 4821",
            level: "victim",
          },
          position: { x: 100, y: 220 },
        },
        {
          data: {
            id: "l1",
            label: "L1 COLLECTOR\n•••• 9172",
            level: "l1",
          },
          position: { x: 280, y: 220 },
        },
        {
          data: {
            id: "l2a",
            label: "L2 DISTRIBUTOR\n•••• 3318",
            level: "l2",
          },
          position: { x: 470, y: 120 },
        },
        {
          data: {
            id: "l2b",
            label: "L2 DISTRIBUTOR\n•••• 7724",
            level: "l2",
          },
          position: { x: 470, y: 220 },
        },
        {
          data: {
            id: "l2c",
            label: "L2 DISTRIBUTOR\n•••• 1190",
            level: "l2",
          },
          position: { x: 470, y: 320 },
        },
        {
          data: {
            id: "terminal1",
            label: "L3 TERMINAL\nWALLET",
            level: "l3",
          },
          position: { x: 680, y: 120 },
        },
        {
          data: {
            id: "terminal2",
            label: "L3 TERMINAL\nCRYPTO",
            level: "l3",
          },
          position: { x: 680, y: 320 },
        },

        // EDGES
        {
          data: {
            id: "e1",
            source: "victim",
            target: "l1",
            amount: "₹1,25,000",
          },
        },
        {
          data: {
            id: "e2",
            source: "l1",
            target: "l2a",
            amount: "₹42,000",
          },
        },
        {
          data: {
            id: "e3",
            source: "l1",
            target: "l2b",
            amount: "₹38,000",
          },
        },
        {
          data: {
            id: "e4",
            source: "l1",
            target: "l2c",
            amount: "₹31,500",
          },
        },
        {
          data: {
            id: "e5",
            source: "l2a",
            target: "terminal1",
            amount: "₹40,800",
          },
        },
        {
          data: {
            id: "e6",
            source: "l2c",
            target: "terminal2",
            amount: "₹29,700",
          },
        },
      ],

      style: [
        {
          selector: "node",
          style: {
            width: 64,
            height: 64,
            label: "data(label)",
            "text-wrap": "wrap",
            "text-max-width": "90px",
            "text-valign": "center",
            "text-halign": "center",
            color: "#e2e8f0",
            "font-family": "monospace",
            "font-size": 9,
            "background-color": "#111827",
            "border-width": 3,
            "border-color": "#64748b",
            "text-outline-width": 3,
            "text-outline-color": "#05080d",
          },
        },

        {
          selector: 'node[level = "victim"]',
          style: {
            width: 76,
            height: 76,
            "background-color": "#083344",
            "border-color": "#22d3ee",
            "border-width": 4,
            color: "#67e8f9",
          },
        },

        {
          selector: 'node[level = "l1"]',
          style: {
            width: 70,
            height: 70,
            "background-color": "#451a03",
            "border-color": "#f59e0b",
            "border-width": 4,
            color: "#fcd34d",
          },
        },

        {
          selector: 'node[level = "l2"]',
          style: {
            width: 68,
            height: 68,
            "background-color": "#3b0764",
            "border-color": "#c084fc",
            "border-width": 4,
            color: "#e9d5ff",
          },
        },

        {
          selector: 'node[level = "l3"]',
          style: {
            width: 72,
            height: 72,
            "background-color": "#450a0a",
            "border-color": "#ef4444",
            "border-width": 4,
            color: "#fecaca",
          },
        },

        {
          selector: "edge",
          style: {
            width: 3,
            "line-color": "#64748b",
            "target-arrow-color": "#cbd5e1",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            opacity: 1,
          },
        },

        {
          selector: "node:selected",
          style: {
            "border-color": "#ffffff",
            "border-width": 5,
            "overlay-color": "#22d3ee",
            "overlay-padding": 10,
            "overlay-opacity": 0.2,
          },
        },

        {
          selector: "edge:selected",
          style: {
            width: 5,
            "line-color": "#22d3ee",
            "target-arrow-color": "#22d3ee",
          },
        },
      ],

      layout: {
        name: "preset",
        fit: false,
      },

      minZoom: 0.4,
      maxZoom: 2.5,
    });

    cyRef.current = cy;

    // IMPORTANT: force Cytoscape to calculate its real size
    requestAnimationFrame(() => {
      cy.resize();

      cy.fit(cy.elements(), 50);

      cy.center();

      cy.zoom(cy.zoom() * 0.9);
    });

    // Also resize when browser/container changes
    const resizeObserver = new ResizeObserver(() => {
      cy.resize();
      cy.fit(cy.elements(), 50);
    });

    resizeObserver.observe(container);

    // Node interaction
    cy.on("tap", "node", (event) => {
      const node = event.target;

      cy.nodes().unselect();

      node.select();

      console.log("ACCOUNT SELECTED:", {
        account: node.data("label"),
        level: node.data("level"),
      });
    });

    // Edge interaction
    cy.on("tap", "edge", (event) => {
      const edge = event.target;

      console.log("TRANSACTION:", {
        id: edge.id(),
        amount: edge.data("amount"),
      });
    });

    // Pulsing terminal nodes
    const pulse = setInterval(() => {
      cy.nodes('[level = "l3"]').animate(
        {
          style: {
            "border-width": 7,
          },
        },
        {
          duration: 350,
        }
      );

      setTimeout(() => {
        cy.nodes('[level = "l3"]').animate(
          {
            style: {
              "border-width": 4,
            },
          },
          {
            duration: 350,
          }
        );
      }, 350);
    }, 1400);

    return () => {
      clearInterval(pulse);
      resizeObserver.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05080d]">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute left-[5%] top-[25%] h-56 w-56 rounded-full bg-cyan-500/10 blur-[100px]" />

        <div className="absolute left-[42%] top-[15%] h-64 w-64 rounded-full bg-violet-500/10 blur-[110px]" />

        <div className="absolute right-[5%] bottom-[15%] h-56 w-56 rounded-full bg-red-500/10 blur-[100px]" />
      </div>

      {/* Graph canvas */}
      <div
        ref={graphRef}
        className="absolute inset-0 z-[1] h-full w-full"
      />

      {/* Legend */}
      <div className="absolute left-4 top-4 z-10 flex gap-2">
        <Legend color="bg-cyan-400" label="VICTIM" />
        <Legend color="bg-amber-400" label="L1" />
        <Legend color="bg-violet-400" label="L2" />
        <Legend color="bg-red-400" label="L3 TERMINAL" />
      </div>

      {/* Status */}
      <div className="absolute bottom-4 left-4 z-10 flex items-center gap-4 rounded-lg border border-white/10 bg-black/70 px-4 py-2 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />

          <span className="font-mono text-[9px] tracking-wider text-cyan-300">
            TRACE ACTIVE
          </span>
        </div>

        <div className="h-3 w-px bg-white/10" />

        <span className="font-mono text-[9px] text-slate-500">
          7 NODES • 6 EDGES • 3 HOPS
        </span>
      </div>
    </div>
  );
};

function Legend({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-white/10 bg-black/70 px-2.5 py-1.5 backdrop-blur-md">
      <span className={`h-2 w-2 rounded-full ${color}`} />

      <span className="font-mono text-[8px] tracking-wider text-slate-300">
        {label}
      </span>
    </div>
  );
}

export default TransactionGraph;