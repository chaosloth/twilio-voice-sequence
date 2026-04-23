import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface ArchNode {
  id: string;
  label: string;
  sublabel: string;
  description: string;
  extendedDetails: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  group: string;
}

interface ArchConnection {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

// Layout: Caller & Carrier on left, Twilio in middle-left, 3rd-party middle-right,
// AI layer as a vertical stack on the right
const nodes: ArchNode[] = [
  // AI Layer — vertical stack on right
  {
    id: 'maestro', label: 'Conversation Orchestrator', sublabel: 'Maestro',
    description: 'The central AI orchestrator that coordinates all conversation components in real-time.',
    extendedDetails: 'Receives transcriptions via WSS, queries Conversation Memory for caller context, dispatches to Conversation Intelligence for analysis, sends enriched prompts to the LLM, and returns responses to the Media Engine. The brain of the AI conversation loop.',
    x: 820, y: 140, w: 200, h: 70, color: '#8B5CF6', group: 'ai',
  },
  {
    id: 'memora', label: 'Conversation Memory', sublabel: 'Memora',
    description: 'Long-term memory store for caller profiles, interaction history, and conversation context.',
    extendedDetails: 'Persists caller profiles, previous call summaries, sentiment trends, and preferences. Enables continuity across multiple interactions so the AI (and agents) never ask "How can I help you?" redundantly.',
    x: 820, y: 230, w: 200, h: 70, color: '#8B5CF6', group: 'ai',
  },
  {
    id: 'cintel', label: 'Conversation Intelligence', sublabel: 'CINTEL',
    description: 'Real-time NLU engine that classifies intent, detects sentiment, and flags escalation triggers.',
    extendedDetails: 'Performs intent classification (Order_Status, Billing, Technical_Support), sentiment analysis with confidence scores, and monitors escalation thresholds. When sentiment drops below -0.8, triggers warm transfer to a human agent.',
    x: 820, y: 320, w: 200, h: 70, color: '#8B5CF6', group: 'ai',
  },
  {
    id: 'tac', label: 'Agent Connect', sublabel: 'TAC',
    description: 'Agent builder and connector that bridges AI orchestration with human agents and LLM capabilities.',
    extendedDetails: 'TAC (Twilio Agent Connect) provides tools for building AI agents and connecting them to Sierra\'s orchestration layer and external LLMs. It manages the handoff lifecycle: pulls session context from Conversation Memory, creates enriched TaskRouter tasks, and injects AI transcripts and summaries into Flex so agents have full awareness.',
    x: 820, y: 410, w: 200, h: 70, color: '#8B5CF6', group: 'ai',
  },
  {
    id: 'llm', label: 'LLM Engine', sublabel: 'GPT-4.5T / Claude 3.7',
    description: 'Large Language Model that generates contextual, personalized responses to caller queries.',
    extendedDetails: 'Supports GPT-4.5 Turbo or Claude 3.7 Sonnet. Receives enriched prompts containing conversation history, caller profile, and intent/sentiment analysis. Generates natural, personalized responses that the TTS provider synthesizes into speech.',
    x: 820, y: 500, w: 200, h: 70, color: '#8B5CF6', group: 'ai',
  },

  // Caller & Carrier layer
  {
    id: 'ue', label: 'Handset (UE)', sublabel: '3GPP / VoLTE',
    description: 'The end-user mobile handset initiating the voice call via VoLTE or VoNR.',
    extendedDetails: 'A 3GPP-compliant User Equipment (UE) in Richmond, VIC. Supports AMR-WB and Opus codecs for high-quality voice over the carrier\'s IMS infrastructure.',
    x: 60, y: 155, w: 220, h: 70, color: '#F22F46', group: 'caller',
  },
  {
    id: 'ims', label: 'Carrier IMS', sublabel: 'P-CSCF / S-CSCF',
    description: 'The carrier\'s IP Multimedia Subsystem core that handles SIP signaling and call routing.',
    extendedDetails: 'Consists of Proxy-CSCF (network edge) and Serving-CSCF (routing logic). Routes calls between the handset and interconnected networks via SIP, handling registration, authentication, and session management.',
    x: 60, y: 250, w: 220, h: 70, color: '#F22F46', group: 'carrier',
  },

  // Twilio platform layer
  {
    id: 'supernet', label: 'Super Network', sublabel: 'AU1 Gateway',
    description: 'Twilio\'s global carrier interconnect network that receives inbound calls from carrier IMS.',
    extendedDetails: 'The AU1 Gateway in Australia receives SIP INVITEs from the carrier, performs number-to-account mapping, and triggers the appropriate Twilio Studio Flow for call handling.',
    x: 380, y: 155, w: 200, h: 70, color: '#F22F46', group: 'twilio',
  },
  {
    id: 'studio', label: 'Studio Flow', sublabel: 'IVR Orchestration',
    description: 'Twilio Studio visual flow builder that orchestrates call handling logic.',
    extendedDetails: 'A low-code IVR builder that defines the call flow. Executes the ConversationRelay widget with configured STT/TTS providers, connecting the caller\'s audio to the AI pipeline.',
    x: 380, y: 250, w: 200, h: 70, color: '#F22F46', group: 'twilio',
  },
  {
    id: 'mediaas', label: 'Media Engine', sublabel: 'ConversationRelay',
    description: 'Twilio\'s real-time media processing engine where ConversationRelay runs, bridging audio between the caller and AI services.',
    extendedDetails: 'ConversationRelay runs on the Media Engine (invoked by Studio). Handles RTP ↔ PCM transcoding, maintains persistent WSS connections to TAC, and streams audio to/from STT and TTS providers. Also forwards audio to CINTEL for real-time analysis.',
    x: 380, y: 375, w: 200, h: 70, color: '#F22F46', group: 'twilio',
  },
  {
    id: 'taskrouter', label: 'TaskRouter', sublabel: 'Workflow Engine',
    description: 'Twilio\'s intelligent task routing engine that matches tasks to available agents.',
    extendedDetails: 'Evaluates workflow rules against task attributes (intent, sentiment, skill requirements). Assigns priority, selects the optimal queue, and creates reservations for matching agents in real-time.',
    x: 380, y: 490, w: 200, h: 70, color: '#F22F46', group: 'twilio',
  },
  {
    id: 'flex', label: 'Twilio Flex', sublabel: 'Agent UI',
    description: 'Twilio\'s programmable contact center UI where human agents handle escalated calls.',
    extendedDetails: 'A fully customizable React-based agent desktop. Flex Plugins inject AI conversation context (transcript, summary, sentiment) so agents have full awareness before speaking with the customer.',
    x: 380, y: 595, w: 200, h: 70, color: '#F22F46', group: 'twilio',
  },

  // 3rd party providers — stacked below caller/carrier
  {
    id: 'stt', label: 'STT Provider', sublabel: 'Deepgram / AWS / GCP',
    description: 'Third-party Speech-to-Text service that transcribes caller audio in real-time.',
    extendedDetails: 'Supports Deepgram Nova-3, Amazon Transcribe, or Google Cloud Speech-to-Text. Receives streaming PCM audio via gRPC/WSS and returns JSON transcriptions with sub-300ms latency.',
    x: 60, y: 400, w: 220, h: 70, color: '#10B981', group: '3rd-party',
  },
  {
    id: 'tts', label: 'TTS Provider', sublabel: 'ElevenLabs / AWS / GCP',
    description: 'Third-party Text-to-Speech service that synthesizes AI responses into natural audio.',
    extendedDetails: 'Supports ElevenLabs Flash v2.5, Amazon Polly, or Google Cloud TTS. Receives text prompts and streams synthesized audio with sub-100ms first-token latency for near-instantaneous responses.',
    x: 60, y: 495, w: 220, h: 70, color: '#10B981', group: '3rd-party',
  },
  {
    id: 's3', label: 'AWS S3', sublabel: 'Recording Storage',
    description: 'Cloud object storage for call recordings and compliance archives.',
    extendedDetails: 'AWS S3 buckets configured for call recording storage. Supports lifecycle policies, server-side encryption, and integration with compliance and quality assurance workflows.',
    x: 60, y: 595, w: 220, h: 70, color: '#10B981', group: '3rd-party',
  },
  {
    id: 'crm', label: 'CRM', sublabel: 'Salesforce / HubSpot',
    description: 'Customer Relationship Management platform storing customer records and interaction history.',
    extendedDetails: 'A third-party CRM (e.g., Salesforce, HubSpot, or Zendesk) that serves as the system of record for customer data. Studio queries the CRM at call arrival and pushes interaction summaries back after escalation.',
    x: 60, y: 690, w: 220, h: 70, color: '#10B981', group: '3rd-party',
  },
];

const connections: ArchConnection[] = [
  { from: 'ue', to: 'ims', label: 'SIP / RTP' },
  { from: 'ims', to: 'supernet', label: 'SIP INVITE' },
  { from: 'supernet', to: 'studio', label: 'Webhook' },
  { from: 'studio', to: 'mediaas', label: 'TwiML' },
  { from: 'mediaas', to: 'stt', label: 'gRPC Audio', dashed: true },
  { from: 'mediaas', to: 'tts', label: 'WSS Text', dashed: true },
  { from: 'mediaas', to: 'tac', label: 'WSS (ConvRelay)' },
  { from: 'tac', to: 'maestro', label: 'Passive Analysis' },
  { from: 'tac', to: 'memora', label: 'Context R/W' },
  { from: 'tac', to: 'llm', label: 'Inference' },
  { from: 'mediaas', to: 'cintel', label: 'Audio Stream' },
  { from: 'cintel', to: 'memora', label: 'Analysis + Flag' },
  { from: 'tac', to: 'studio', label: 'Handoff Payload' },
  { from: 'studio', to: 'taskrouter', label: 'Create Task' },
  { from: 'taskrouter', to: 'flex', label: 'Reservation' },
  { from: 'flex', to: 'memora', label: 'Log Resolution' },
  { from: 'mediaas', to: 'cintel', label: 'Stream Audio' },
  { from: 'cintel', to: 'memora', label: 'Profile Updates' },
  { from: 'mediaas', to: 's3', label: 'Call Recording', dashed: true },
  { from: 'studio', to: 'crm', label: 'Customer Lookup', dashed: true },
  { from: 'studio', to: 'crm', label: 'Push Interaction' },
  { from: 'supernet', to: 'maestro', label: 'Init Orchestrator' },
  { from: 'flex', to: 'memora', label: 'Fetch Context' },
  { from: 'supernet', to: 'cintel', label: 'Analyze Call' },
  { from: 'tac', to: 'crm', label: 'Tool Call (LLM)', dashed: true },
];

const groups = [
  { id: 'ai', label: 'AI & Intelligence Layer', x: 795, y: 110, w: 250, h: 480, color: '#8B5CF6' },
  { id: 'caller', label: 'Caller & Carrier', x: 35, y: 125, w: 270, h: 215, color: '#F22F46' },
  { id: 'twilio', label: 'Twilio Platform', x: 355, y: 125, w: 250, h: 560, color: '#F22F46' },
  { id: '3rd-party', label: '3rd-Party Providers', x: 35, y: 370, w: 270, h: 415, color: '#10B981' },
];

function getNodeCenter(node: ArchNode) {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}

function getEdgePoint(fromCenter: { x: number; y: number }, toCenter: { x: number; y: number }, node: ArchNode) {
  const dx = toCenter.x - fromCenter.x;
  const dy = toCenter.y - fromCenter.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const hw = node.w / 2;
  const hh = node.h / 2;

  if (absDx * hh > absDy * hw) {
    const sign = dx > 0 ? 1 : -1;
    return { x: fromCenter.x + sign * hw, y: fromCenter.y + (dy / absDx) * hw };
  } else {
    const sign = dy > 0 ? 1 : -1;
    return { x: fromCenter.x + (dx / absDy) * hh, y: fromCenter.y + sign * hh };
  }
}

export function ArchitectureView() {
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const isPanning = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });

  const baseW = 1100;
  const baseH = 740;

  // viewBox state: x, y, w, h
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, w: baseW, h: baseH });

  const selectedNodeData = selectedNode ? nodes.find((n) => n.id === selectedNode) : null;

  const zoomLevel = baseW / viewBox.w;

  const applyZoom = useCallback((factor: number, cx?: number, cy?: number) => {
    setViewBox((prev) => {
      const newW = Math.max(baseW * 0.5, Math.min(baseW * 2, prev.w / factor));
      const newH = Math.max(baseH * 0.5, Math.min(baseH * 2, prev.h / factor));
      // zoom toward center of viewBox or toward a specific point
      const focusX = cx ?? (prev.x + prev.w / 2);
      const focusY = cy ?? (prev.y + prev.h / 2);
      const newX = focusX - (focusX - prev.x) * (newW / prev.w);
      const newY = focusY - (focusY - prev.y) * (newH / prev.h);
      return { x: newX, y: newY, w: newW, h: newH };
    });
  }, []);

  const handleZoomIn = useCallback(() => applyZoom(1.2), [applyZoom]);
  const handleZoomOut = useCallback(() => applyZoom(1 / 1.2), [applyZoom]);
  const handleReset = useCallback(() => setViewBox({ x: 0, y: 0, w: baseW, h: baseH }), []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    // Only start pan on background (not on nodes)
    if ((e.target as Element).tagName === 'svg' || (e.target as Element).closest('[data-bg]')) {
      isPanning.current = true;
      lastPointer.current = { x: e.clientX, y: e.clientY };
      (e.target as Element).closest('svg')?.setPointerCapture(e.pointerId);
    }
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isPanning.current) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = ((e.clientX - lastPointer.current.x) / rect.width) * viewBox.w;
    const dy = ((e.clientY - lastPointer.current.y) / rect.height) * viewBox.h;
    setViewBox((prev) => ({ ...prev, x: prev.x - dx, y: prev.y - dy }));
    lastPointer.current = { x: e.clientX, y: e.clientY };
  }, [viewBox]);

  const handlePointerUp = useCallback(() => {
    isPanning.current = false;
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const sx = (e.clientX - rect.left) / rect.width;
      const sy = (e.clientY - rect.top) / rect.height;
      const svgX = viewBox.x + sx * viewBox.w;
      const svgY = viewBox.y + sy * viewBox.h;
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      applyZoom(factor, svgX, svgY);
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [viewBox, applyZoom]);

  return (
    <div className="w-full h-full flex flex-col relative">
      <div className="flex-1 overflow-hidden p-4">
        <svg
          ref={svgRef}
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          className="w-full h-full select-none"
          style={{ cursor: isPanning.current ? 'grabbing' : 'grab', userSelect: 'none', WebkitUserSelect: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Background rect for panning */}
          <rect data-bg="true" x={viewBox.x - 2000} y={viewBox.y - 2000} width={viewBox.w + 4000} height={viewBox.h + 4000} fill="transparent" />
          {/* Group backgrounds */}
          {groups.map((g) => (
            <g key={g.id}>
              <rect
                x={g.x}
                y={g.y}
                width={g.w}
                height={g.h}
                rx={12}
                fill={g.color + '08'}
                stroke={g.color + '50'}
                strokeWidth={2.5}
                strokeDasharray="6 3"
              />
              <text x={g.x + 10} y={g.y + 18} fill={g.color + '80'} fontSize={11} fontFamily="Space Grotesk, sans-serif">
                {g.label}
              </text>
            </g>
          ))}

          {/* Connections */}
          {connections.map((conn, i) => {
            const fromNode = nodes.find((n) => n.id === conn.from)!;
            const toNode = nodes.find((n) => n.id === conn.to)!;
            const fromC = getNodeCenter(fromNode);
            const toC = getNodeCenter(toNode);
            const p1 = getEdgePoint(fromC, toC, fromNode);
            const p2 = getEdgePoint(toC, fromC, toNode);

            const highlighted = hoveredNode === conn.from || hoveredNode === conn.to;
            const dimmed = hoveredNode !== null && !highlighted;

            return (
              <g key={i} opacity={dimmed ? 0.15 : 1} style={{ transition: 'opacity 0.2s' }}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={highlighted ? '#F22F46' : '#F22F46'}
                  strokeWidth={highlighted ? 2 : 1}
                  strokeDasharray={conn.dashed ? '5 3' : undefined}
                  opacity={highlighted ? 1 : 0.4}
                  markerEnd="url(#arrowhead)"
                />
                {conn.label && (
                  <text
                    x={(p1.x + p2.x) / 2}
                    y={(p1.y + p2.y) / 2 - 6}
                    fill="#fff"
                    fontSize={8}
                    textAnchor="middle"
                    fontFamily="Space Grotesk, sans-serif"
                    opacity={highlighted ? 1 : 0.5}
                  >
                    {conn.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Arrow marker */}
          <defs>
            <marker id="arrowhead" markerWidth="6" markerHeight="4" refX="6" refY="2" orient="auto">
              <polygon points="0 0, 6 2, 0 4" fill="#F22F46" opacity="0.6" />
            </marker>
          </defs>

          {/* Nodes */}
          {nodes.map((node) => {
            const highlighted = hoveredNode === node.id;
            const connected =
              hoveredNode !== null &&
              connections.some(
                (c) => (c.from === hoveredNode && c.to === node.id) || (c.to === hoveredNode && c.from === node.id)
              );
            const dimmed = hoveredNode !== null && !highlighted && !connected;

            return (
              <g
                key={node.id}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
                onClick={() => setSelectedNode(node.id)}
                style={{ cursor: 'pointer' }}
                opacity={dimmed ? 0.2 : 1}
              >
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={10}
                  fill={selectedNode === node.id ? node.color + '20' : '#121E33'}
                  stroke={highlighted || selectedNode === node.id ? node.color : node.color + '80'}
                  strokeWidth={highlighted || selectedNode === node.id ? 3 : 2}
                />
                <text
                  x={node.x + node.w / 2}
                  y={node.y + 28}
                  fill="#fff"
                  fontSize={12}
                  textAnchor="middle"
                  fontFamily="Space Grotesk, sans-serif"
                >
                  {node.label}
                </text>
                <text
                  x={node.x + node.w / 2}
                  y={node.y + 48}
                  fill="#ffffff80"
                  fontSize={10}
                  textAnchor="middle"
                  fontFamily="Space Grotesk, sans-serif"
                >
                  {node.sublabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Detail Drawer */}
      <AnimatePresence>
        {selectedNodeData && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-end bg-transparent pointer-events-auto"
            onClick={() => setSelectedNode(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="bg-[#121E33] border-l-2 border-[#F22F46] w-full max-w-md h-full overflow-y-auto relative shadow-2xl shadow-black/50"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="sticky top-0 bg-[#121E33]/95 backdrop-blur z-10 border-b border-[#F22F46]/20 p-6 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: selectedNodeData.color }}
                  />
                  <div className="text-white/60 text-sm">
                    {groups.find((g) => g.id === selectedNodeData.group)?.label}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedNode(null)}
                  className="p-2 rounded-lg bg-[#0A1628] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all"
                  aria-label="Close"
                >
                  <X className="w-5 h-5 text-white" />
                </button>
              </div>

              {/* Content */}
              <div className="p-6">
                <h2 className="text-2xl text-white mb-1" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                  {selectedNodeData.label}
                </h2>
                <div className="text-white/50 text-sm mb-6">{selectedNodeData.sublabel}</div>

                <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5 mb-6">
                  <div className="text-[#F22F46] text-sm mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Summary</div>
                  <div className="text-white/90 text-sm leading-relaxed">{selectedNodeData.description}</div>
                </div>

                <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5 mb-6">
                  <div className="text-[#F22F46] text-sm mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Technical Details</div>
                  <div className="text-white/80 text-sm leading-relaxed">{selectedNodeData.extendedDetails}</div>
                </div>

                {/* Connected components */}
                <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5">
                  <div className="text-[#F22F46] text-sm mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Connections</div>
                  <div className="flex flex-col gap-2">
                    {connections
                      .filter((c) => c.from === selectedNodeData.id || c.to === selectedNodeData.id)
                      .map((c, i) => {
                        const otherId = c.from === selectedNodeData.id ? c.to : c.from;
                        const otherNode = nodes.find((n) => n.id === otherId);
                        const direction = c.from === selectedNodeData.id ? '→' : '←';
                        return (
                          <button
                            key={i}
                            className="flex items-center gap-2 text-sm text-white/70 hover:text-white transition-colors text-left"
                            onClick={() => setSelectedNode(otherId)}
                          >
                            <span className="text-[#F22F46]">{direction}</span>
                            <span>{otherNode?.label}</span>
                            {c.label && <span className="text-white/40 text-xs">({c.label})</span>}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Zoom Controls */}
      <div className="absolute bottom-6 right-6 z-40 flex items-center gap-2 bg-[#0A1628]/90 backdrop-blur border border-[#F22F46]/30 rounded-xl px-2 py-1.5">
        <button
          className="p-1.5 rounded-lg hover:bg-[#1a2942] transition-all"
          onClick={handleZoomOut}
          aria-label="Zoom Out"
        >
          <ZoomOut className="w-4 h-4 text-white" />
        </button>
        <span className="text-white/60 text-xs w-10 text-center" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
          {Math.round(zoomLevel * 100)}%
        </span>
        <button
          className="p-1.5 rounded-lg hover:bg-[#1a2942] transition-all"
          onClick={handleZoomIn}
          aria-label="Zoom In"
        >
          <ZoomIn className="w-4 h-4 text-white" />
        </button>
        <div className="w-px h-5 bg-white/20 mx-1" />
        <button
          className="p-1.5 rounded-lg hover:bg-[#1a2942] transition-all"
          onClick={handleReset}
          aria-label="Reset Zoom"
        >
          <Maximize2 className="w-4 h-4 text-white" />
        </button>
      </div>
    </div>
  );
}