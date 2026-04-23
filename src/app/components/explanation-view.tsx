import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown } from 'lucide-react';

interface Phase {
  title: string;
  steps: string;
  description: string;
  components: string[];
  color: string;
}

const phases: Phase[] = [
  {
    title: 'Phase 1: 3GPP / IMS Signaling & CRM Lookup',
    steps: 'Steps 1–7',
    description:
      'The caller\'s handset in Richmond initiates a VoLTE/VoNR call via the carrier IMS Core. SIP INVITE with SDP media negotiation (AMR-WB, Opus) is sent through the P-CSCF/S-CSCF to the Twilio Super Network AU1 Gateway. Studio is triggered and queries the CRM for customer account details and open cases.',
    components: ['Handset (UE)', 'Carrier IMS', 'Twilio Super Network', 'Studio', 'CRM'],
    color: '#F22F46',
  },
  {
    title: 'Phase 2: Ringing, Call Answer & Completion',
    steps: 'Steps 8–16',
    description:
      'Twilio sends SIP 180 Ringing back through the carrier IMS to the handset so the caller hears ringback while CRM lookup and AI initialization complete. The Super Network automatically initializes the Conversation Orchestrator (Maestro). The Media Engine then signals SIP Answer, and the three-way SIP handshake completes (200 OK → ACK) end-to-end, formally establishing the call.',
    components: ['Super Network', 'Carrier IMS', 'Handset', 'Maestro', 'Media Engine'],
    color: '#F22F46',
  },
  {
    title: 'Phase 3: Studio, Relay & Provider Handshake',
    steps: 'Steps 17–22',
    description:
      'Studio executes the ConversationRelay widget on the Media Engine. The Media Engine establishes a secure WSS connection to Agent Connect (TAC), the application logic layer that orchestrates the AI conversation. The Media Engine also opens persistent streaming connections to the STT provider (Deepgram Nova-3) and TTS provider (ElevenLabs Flash v2.5).',
    components: ['Twilio Studio Flow', 'Media Engine', 'Agent Connect (TAC)', 'STT (Deepgram)', 'TTS (ElevenLabs)'],
    color: '#8B5CF6',
  },
  {
    title: 'Phase 4: Sierra Context Loading',
    steps: 'Steps 23–24',
    description:
      'TAC queries Conversation Memory (Memora) for the caller\'s historical context using the caller ID. Memora returns the user profile, preferences, previous call summaries, and sentiment history. TAC uses this data to enrich LLM prompts for personalized AI responses.',
    components: ['Agent Connect (TAC)', 'Memora'],
    color: '#8B5CF6',
  },
  {
    title: 'Phase 5: Voice Interaction Loop',
    steps: 'Steps 25–39',
    description:
      'The core AI loop: caller speaks → RTP audio → Media Engine streams PCM to STT → transcription forwarded to TAC via ConversationRelay WSS → TAC forwards to Maestro for passive analysis (intent/sentiment) → TAC sends enriched context to LLM → LLM issues a tool call (get_order_status) → TAC queries the CRM for live data → CRM returns order details → TAC sends tool result back to LLM → LLM generates a personalized response with real-time data → TAC sends text to Media Engine → TTS synthesizes audio → RTP back to caller. Sub-400ms total round-trip.',
    components: ['Handset', 'Media Engine', 'STT', 'TTS', 'Agent Connect (TAC)', 'Maestro', 'LLM Engine', 'CRM'],
    color: '#10B981',
  },
  {
    title: 'Phase 6: Escalation Decision',
    steps: 'Steps 40–44',
    description:
      'The Media Engine forwards conversation audio to Conversation Intelligence (CINTEL) for real-time analysis. CINTEL detects negative sentiment exceeding the threshold (-0.8) and pushes analysis results plus an escalation flag to Memora. Memora in turn notifies TAC of the escalation.',
    components: ['Media Engine', 'CINTEL', 'Memora', 'Agent Connect (TAC)'],
    color: '#8B5CF6',
  },
  {
    title: 'Phase 7: Human Handoff & Task Routing',
    steps: 'Steps 45–52',
    description:
      'TAC pushes session context to Memora and returns the enriched handoff payload to Studio. Studio pushes interaction data to the CRM, then creates a TaskRouter Task with enriched attributes. The workflow engine evaluates routing rules, escalates priority for frustrated callers, and creates a Reservation for the best-matched available agent.',
    components: ['Agent Connect (TAC)', 'Memora', 'Studio', 'CRM', 'TaskRouter', 'Twilio Flex'],
    color: '#F22F46',
  },
  {
    title: 'Phase 8: Agent Acceptance & Contextual Awareness',
    steps: 'Steps 53–56',
    description:
      'Agent Alice accepts the reservation in Flex, then the UI fetches full conversation context directly from Memora using the memora_sid. Memora injects the AI transcript, summary, sentiment trajectory, and caller profile into the Flex UI so the agent is fully briefed.',
    components: ['Twilio Flex', 'TaskRouter', 'Memora'],
    color: '#F22F46',
  },
  {
    title: 'Phase 9: Conference Bridging',
    steps: 'Steps 57–61',
    description:
      'TaskRouter creates a conference on the Media Engine, bridging the caller (A-Leg RTP) with the agent (B-Leg WebRTC). The agent connects via the Twilio Voice JS SDK with ICE/DTLS-SRTP negotiation. Bidirectional audio flows seamlessly.',
    components: ['TaskRouter', 'Media Engine', 'Twilio Flex', 'Handset'],
    color: '#F22F46',
  },
  {
    title: 'Phase 10: Real-Time Conversation Intelligence',
    steps: 'Steps 62–64',
    description:
      'During the live agent-customer call, the Media Engine streams dual-channel conference audio to CINTEL (via the Super Network). CINTEL performs real-time transcription, topic extraction, and sentiment analysis. Observations — events, traits, and key quotes — are continuously pushed into Memora against the customer profile.',
    components: ['Media Engine', 'Super Network', 'CINTEL', 'Memora'],
    color: '#8B5CF6',
  },
  {
    title: 'Phase 11: Post-Call Processing',
    steps: 'Steps 65–66',
    description:
      'After the call concludes, the agent logs resolution notes and disposition codes to Memora. The complete call recording (AI + agent segments) is exported from the Media Engine to AWS S3 for compliance, quality assurance, and training purposes.',
    components: ['Flex', 'Memora', 'Media Engine', 'AWS S3'],
    color: '#F22F46',
  },
];

export function ExplanationView() {
  const [expanded, setExpanded] = useState<number | null>(0);

  return (
    <div className="w-full h-full overflow-y-auto px-12 py-8">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl text-white mb-2">Voice AI Architecture — Step-by-Step Explanation</h2>
        <p className="text-white/50 text-sm mb-8">
          End-to-end flow from 3GPP handset through Twilio ConversationRelay to Sierra AI stack and back.
        </p>

        <div className="flex flex-col gap-3">
          {phases.map((phase, i) => {
            const isOpen = expanded === i;
            return (
              <motion.div
                key={i}
                className="border rounded-xl overflow-hidden"
                style={{ borderColor: isOpen ? phase.color : phase.color + '30' }}
                layout
              >
                <button
                  className="w-full flex items-center gap-4 px-5 py-4 text-left"
                  style={{ backgroundColor: isOpen ? phase.color + '15' : '#121E33' }}
                  onClick={() => setExpanded(isOpen ? null : i)}
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-sm text-white"
                    style={{ backgroundColor: phase.color + '30', border: `1.5px solid ${phase.color}` }}
                  >
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-white text-sm">{phase.title}</div>
                    <div className="text-white/40 text-xs">{phase.steps}</div>
                  </div>
                  <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                    <ChevronDown className="w-4 h-4 text-white/40" />
                  </motion.div>
                </button>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 pt-1">
                        <p className="text-white/80 text-sm leading-relaxed mb-4">{phase.description}</p>
                        <div className="flex flex-wrap gap-2">
                          {phase.components.map((comp) => (
                            <span
                              key={comp}
                              className="px-2.5 py-1 rounded-md text-xs text-white/90"
                              style={{ backgroundColor: phase.color + '20', border: `1px solid ${phase.color}40` }}
                            >
                              {comp}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}