import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, X } from 'lucide-react';
import { ViewModeSwitcher, ViewMode } from './view-mode-switcher';
import { ArchitectureView } from './architecture-view';
import { ExplanationView } from './explanation-view';

interface Participant {
  id: string;
  label: string;
  sublabel: string;
  isThirdParty?: boolean;
  description?: string;
  extendedDetails?: string;
}

interface Message {
  from: string;
  to: string;
  label: string;
  sublabel?: string;
  type: 'request' | 'response';
}

interface Note {
  position: 'span';
  participants: string[];
  label: string;
  color?: string;
}

interface Step {
  type: 'note' | 'message';
  note?: Note;
  message?: Message;
  details?: string;
  extendedDetails?: string;
  // Marks a step as belonging to an optional layer (see OPTIONAL_GROUPS).
  // Absent = always visible.
  optional?: string;
}

interface OptionalGroup {
  id: string;
  label: string;
  description: string;
}

// Registry of optional step layers. Add new groups here and tag steps with
// `optional: '<id>'` to make them togglable.
const OPTIONAL_GROUPS: OptionalGroup[] = [
  {
    id: 'stirshaken',
    label: 'STIR/SHAKEN',
    description: 'Carrier IMS signs the call (STI-AS, PASSporT); Twilio verifies the signature (STI-VS).',
  },
];

const participantInteractions: Record<string, string[]> = {};

const participants: Participant[] = [
  { id: 'ue', label: 'Handset', sublabel: '(Richmond, VIC)\n3GPP UE',
    description: 'The end-user mobile handset initiating the voice call via VoLTE or VoNR.',
    extendedDetails: 'A 3GPP-compliant User Equipment (UE) in Richmond, VIC. Supports AMR-WB and Opus codecs for high-quality voice over the carrier\'s IMS infrastructure.' },
  { id: 'ims', label: 'Carrier IMS', sublabel: '(P-CSCF / S-CSCF)',
    description: 'The carrier\'s IP Multimedia Subsystem core that handles SIP signaling and call routing.',
    extendedDetails: 'Consists of Proxy-CSCF (network edge) and Serving-CSCF (routing logic). Routes calls between the handset and interconnected networks via SIP.' },
  { id: 'supernet', label: 'Twilio Super\nNetwork', sublabel: '(AU1 Gateway)',
    description: 'Twilio\'s global carrier interconnect network that receives inbound calls from carrier IMS.',
    extendedDetails: 'The AU1 Gateway in Australia receives SIP INVITEs from the carrier, performs number-to-account mapping, and triggers the appropriate Twilio Studio Flow.' },
  { id: 'studio', label: 'Twilio\nStudio Flow', sublabel: '',
    description: 'Twilio Studio visual flow builder that orchestrates call handling logic.',
    extendedDetails: 'A low-code IVR builder that defines the call flow. Executes the ConversationRelay widget with configured STT/TTS providers.' },
  { id: 'mediaas', label: 'Twilio\nMedia Engine', sublabel: '',
    description: 'Twilio\'s real-time media processing engine where ConversationRelay runs, bridging audio between the caller and AI services.',
    extendedDetails: 'ConversationRelay runs on the Media Engine (invoked by Studio). Handles RTP to PCM transcoding, maintains persistent WSS connections to TAC, and streams audio to/from STT and TTS providers.' },
  { id: 'stt', label: 'STT', sublabel: '(Speech to Text)\nDeepgram, Amazon, Google', isThirdParty: true,
    description: 'Third-party Speech-to-Text service that transcribes caller audio in real-time.',
    extendedDetails: 'Supports Deepgram Nova-3, Amazon Transcribe, or Google Cloud Speech-to-Text. Receives streaming PCM audio via gRPC/WSS with sub-300ms latency.' },
  { id: 'tts', label: 'TTS', sublabel: '(Text to Speech)\nElevenLabs, Amazon, Google', isThirdParty: true,
    description: 'Third-party Text-to-Speech service that synthesizes AI responses into natural audio.',
    extendedDetails: 'Supports ElevenLabs Flash v2.5, Amazon Polly, or Google Cloud TTS with sub-100ms first-token latency.' },
  { id: 'maestro', label: 'Conversation\nOrchestrator', sublabel: '(Maestro)',
    description: 'The central AI orchestrator that coordinates all conversation components in real-time.',
    extendedDetails: 'Receives transcriptions via WSS, queries Conversation Memory for caller context, dispatches to Conversation Intelligence for analysis, sends enriched prompts to the LLM.' },
  { id: 'memora', label: 'Conversation\nMemory', sublabel: '(Memora)',
    description: 'Long-term memory store for caller profiles, interaction history, and conversation context.',
    extendedDetails: 'Persists caller profiles, previous call summaries, sentiment trends, and preferences. Enables continuity across multiple interactions.' },
  { id: 'cintel', label: 'Conversation\nIntelligence', sublabel: '(CINTEL)',
    description: 'Real-time NLU engine that classifies intent, detects sentiment, and flags escalation triggers.',
    extendedDetails: 'Performs intent classification, sentiment analysis with confidence scores, and monitors escalation thresholds.' },
  { id: 'tac', label: 'Agent\nConnect', sublabel: '(TAC)',
    description: 'The application logic layer that stitches together the AI conversation flow, connecting Media Engine to LLMs, Memory, and Orchestrator.',
    extendedDetails: 'TAC receives the ConversationRelay WSS connection from the Media Engine and drives the entire AI pipeline: querying Memora for context, forwarding text to Maestro for passive analysis, sending enriched prompts to the LLM, and managing the handoff lifecycle to human agents.' },
  { id: 'llm', label: 'LLM Engine', sublabel: '(GPT-4.5T / Claude 3.7)', isThirdParty: true,
    description: 'Large Language Model that generates contextual, personalized responses to caller queries.',
    extendedDetails: 'Supports GPT-4.5 Turbo or Claude 3.7 Sonnet. Receives enriched prompts with conversation history, caller profile, and intent/sentiment analysis.' },
  { id: 'taskrouter', label: 'TaskRouter', sublabel: '(Workflow & Engine)',
    description: 'Twilio\'s intelligent task routing engine that matches tasks to available agents.',
    extendedDetails: 'Evaluates workflow rules against task attributes (intent, sentiment, skill requirements). Assigns priority, selects the optimal queue, and creates reservations.' },
  { id: 'flex', label: 'Twilio Flex', sublabel: '(Agent UI)',
    description: 'Twilio\'s programmable contact center UI where human agents handle escalated calls.',
    extendedDetails: 'A fully customizable React-based agent desktop. Flex Plugins inject AI conversation context so agents have full awareness.' },
  { id: 's3', label: 'AWS S3', sublabel: '(Recording Storage)', isThirdParty: true,
    description: 'Cloud object storage for call recordings and compliance archives.',
    extendedDetails: 'AWS S3 buckets configured for call recording storage. Supports lifecycle policies, server-side encryption, and integration with compliance and quality assurance workflows.' },
  { id: 'crm', label: 'CRM', sublabel: '(Salesforce / HubSpot)', isThirdParty: true,
    description: 'Customer Relationship Management platform storing customer records, account details, and interaction history.',
    extendedDetails: 'A third-party CRM system (e.g., Salesforce, HubSpot, or Zendesk) that serves as the system of record for customer data. Studio queries the CRM at call arrival to retrieve account details, open cases, and recent activity — and pushes interaction summaries back after escalation for agent visibility and reporting.' },
];

const steps: Step[] = [
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['ue', 'ims'],
      label: 'Phase 1: 3GPP / IMS Signaling (A-Leg)',
    },
  },
  {
    type: 'message',
    message: {
      from: 'ue',
      to: 'ims',
      label: 'SIP INVITE',
      sublabel: '(SDP: AMR-WB, Opus)',
      type: 'request',
    },
    details: 'Handset in Richmond initiates VoLTE/VoNR call via IMS Core with SDP media negotiation.',
    extendedDetails: 'The User Equipment (UE) in Richmond, VIC initiates a Voice over LTE (VoLTE) or Voice over New Radio (VoNR) call through the IP Multimedia Subsystem (IMS) Core. The SIP INVITE contains Session Description Protocol (SDP) parameters for media negotiation, including support for AMR-WB (Adaptive Multi-Rate Wideband) and Opus codecs for high-quality voice transmission.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'ue',
      label: '100 Trying',
      type: 'response',
    },
    details: 'P-CSCF acknowledges the SIP INVITE and begins processing.',
    extendedDetails: 'The Proxy Call Session Control Function (P-CSCF) receives the SIP INVITE and sends a provisional response "100 Trying" to acknowledge receipt. This indicates that the IMS network is processing the call setup request and searching for the called party.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'ims',
      label: 'Sign PASSporT (STI-AS)',
      sublabel: 'attest=A, orig/dest TNs',
      type: 'request',
    },
    optional: 'stirshaken',
    details: 'Carrier STI-AS signs the call with an attestation-level A PASSporT using its certificate.',
    extendedDetails: 'The carrier IMS invokes its Authentication Service (STI-AS) to construct a PASSporT (Persona Assertion Token) containing the originating and destination TNs, an issued-at timestamp, and attestation level (typically "A" for a subscriber on the carrier\'s own network). The PASSporT is signed with the carrier\'s private key, whose certificate chains to an STI-PA–approved certificate authority.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'supernet',
      label: 'SIP INVITE',
      sublabel: 'To: Sydney Number',
      type: 'request',
    },
    details: 'S-CSCF routes call to Twilio Gateway via carrier peering interface.',
    extendedDetails: 'The Serving Call Session Control Function (S-CSCF) performs routing lookup based on the called number (Sydney destination). It routes the call through the carrier peering interface to the Twilio Super Network gateway, maintaining all signaling parameters and media capabilities from the original INVITE.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'supernet',
      label: 'Identity Header',
      sublabel: 'PASSporT JWT + cert URL',
      type: 'request',
    },
    optional: 'stirshaken',
    details: 'Carrier attaches the signed PASSporT to the INVITE via the SIP Identity header.',
    extendedDetails: 'Alongside the SIP INVITE, the carrier includes a SIP Identity header carrying the compact-form PASSporT JWT and an `info=` parameter pointing to the signing certificate. This travels with the INVITE across the peering interface so the downstream network can verify caller-ID authenticity.',
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'supernet',
      label: 'Verify PASSporT (STI-VS)',
      sublabel: 'Fetch cert, check sig + attestation',
      type: 'request',
    },
    optional: 'stirshaken',
    details: 'Twilio STI-VS fetches the signing cert, verifies the signature, and records the attestation level.',
    extendedDetails: 'Twilio\'s Verification Service (STI-VS) retrieves the carrier\'s public certificate from the URL in the Identity header, validates its chain against the STI-PA trust list, verifies the PASSporT signature, and confirms the orig/dest TNs match the INVITE. The resulting `verstat` (e.g., TN-Validation-Passed) and attestation level are recorded on the call record and exposed to downstream analytics and the Studio Flow.',
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'ims',
      label: '100 Trying',
      type: 'response',
    },
    details: 'Twilio Super Network acknowledges receipt of SIP INVITE.',
    extendedDetails: 'The Twilio Super Network AU1 gateway receives the SIP INVITE from the carrier IMS and sends a provisional "100 Trying" response, confirming that the call has entered the Twilio network and is being processed for further routing.',
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'studio',
      label: 'Trigger Studio Flow',
      sublabel: 'Webhook',
      type: 'request',
    },
    details: 'Super Network maps To number to AccountSid and triggers configured Studio Flow.',
    extendedDetails: 'The Super Network performs number-to-account mapping, identifying the Twilio Account SID associated with the called Sydney number. It then triggers the configured Twilio Studio Flow via webhook, passing call parameters including caller ID, called number, and SIP headers for intelligent call routing.',
  },
  {
    type: 'message',
    message: {
      from: 'studio',
      to: 'crm',
      label: 'Lookup Customer Data',
      sublabel: 'caller_id: +614...',
      type: 'request',
    },
    details: 'Studio queries the CRM to retrieve customer account details and open cases.',
    extendedDetails: 'Twilio Studio executes an HTTP Function to query the CRM (e.g., Salesforce, HubSpot) using the caller ID. This retrieves the customer\'s account record, open support cases, recent purchase history, and any VIP flags — enriching the call context before it enters the AI pipeline.',
  },
  {
    type: 'message',
    message: {
      from: 'crm',
      to: 'studio',
      label: 'Customer Record',
      sublabel: 'Account + Cases',
      type: 'response',
    },
    details: 'CRM returns customer profile, account status, and open cases to Studio.',
    extendedDetails: 'The CRM responds with a structured payload containing the customer\'s name, account tier, open support cases, recent orders, and any flags (e.g., VIP, at-risk). Studio uses this data to configure downstream AI parameters and routing decisions.',
  },

  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['ue', 'supernet'],
      label: 'Phase 2: Ringing, Call Answer & Completion',
    },
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'ims',
      label: 'SIP 180 Ringing',
      sublabel: 'Alerting',
      type: 'response',
    },
    details: 'Twilio Super Network signals alerting to the carrier IMS while AI infrastructure is provisioned.',
    extendedDetails: 'The Twilio Super Network sends a SIP 180 Ringing provisional response back to the carrier IMS to indicate that the called party is being alerted. This gives the caller a ringback tone while Studio completes the CRM lookup, the Media Engine initializes ConversationRelay, and TAC loads caller context from Memora — preventing silence during pre-answer processing.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'ue',
      label: 'SIP 180 Ringing',
      sublabel: 'Local Ringback',
      type: 'response',
    },
    details: 'IMS relays 180 Ringing to the handset, which plays local ringback tone to the caller.',
    extendedDetails: 'The carrier IMS forwards the SIP 180 Ringing to the handset. Without early media, the handset generates a local ringback tone for the caller based on this provisional response. The call remains in the alerting state until the 200 OK answer is received.',
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'maestro',
      label: 'Initialize Orchestrator',
      sublabel: 'Auto on Call Arrival',
      type: 'request',
    },
    details: 'Super Network automatically initializes the Conversation Orchestrator (Maestro) when the call arrives.',
    extendedDetails: 'When the inbound call arrives at the Twilio Super Network, it automatically triggers initialization of the Conversation Orchestrator (Maestro). Maestro is configured for passive analysis of the upcoming conversation — intent classification and sentiment tracking — without driving the conversation flow directly.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'supernet',
      label: 'AI Ready',
      sublabel: 'Signal SIP Answer',
      type: 'request',
    },
    details: 'Media Engine signals that AI is ready to handle the conversation.',
    extendedDetails: 'Once Studio determines the call can be answered and the ConversationRelay is initialized, the Twilio Media Engine signals to the Super Network that it should answer the call. This ensures the caller doesn\'t hear silence or ringing while the AI infrastructure was being prepared.',
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'ims',
      label: 'SIP 200 OK',
      type: 'response',
    },
    details: 'Twilio sends answer signal to carrier IMS.',
    extendedDetails: 'The Twilio Super Network sends a SIP 200 OK response to the carrier IMS, indicating that the call has been answered. This response includes the final SDP parameters for the established media session.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'ue',
      label: 'SIP 200 OK',
      type: 'response',
    },
    details: 'IMS delivers answer to handset, call is established.',
    extendedDetails: 'The carrier IMS forwards the SIP 200 OK to the handset, confirming that the call has been answered. The handset stops ringing and the bidirectional RTP audio flow is fully established for the conversation.',
  },
  {
    type: 'message',
    message: {
      from: 'ue',
      to: 'ims',
      label: 'SIP ACK',
      type: 'request',
    },
    details: 'Handset acknowledges call establishment.',
    extendedDetails: 'The handset sends a SIP ACK (Acknowledgment) message to complete the three-way SIP handshake (INVITE, 200 OK, ACK). This confirms the call is now in the established state and media can flow.',
  },
  {
    type: 'message',
    message: {
      from: 'ims',
      to: 'supernet',
      label: 'SIP ACK',
      type: 'request',
    },
    details: 'IMS forwards ACK to complete three-way handshake.',
    extendedDetails: 'The carrier IMS forwards the SIP ACK to the Twilio Super Network, completing the SIP three-way handshake end-to-end. The call is now fully established and the AI conversation can proceed.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['studio', 'tac'],
      label: 'Phase 3: Studio, Relay & Provider Handshake',
    },
  },
  {
    type: 'message',
    message: {
      from: 'studio',
      to: 'mediaas',
      label: 'Execute ConversationRelay',
      sublabel: '<Connect><ConversationRelay>',
      type: 'request',
    },
    details: 'Studio executes ConversationRelay widget with attributes: transcriptionProvider="deepgram", ttsProvider="elevenlabs"',
    extendedDetails: 'Twilio Studio executes the ConversationRelay widget, a specialized TwiML element that establishes a bidirectional real-time communication channel. The widget is configured with specific AI providers: Deepgram for Speech-to-Text (STT) transcription and ElevenLabs for Text-to-Speech (TTS) synthesis. This creates the foundation for conversational AI interaction.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'tac',
      label: 'WSS Handshake',
      sublabel: 'ConversationRelay Upgrade',
      type: 'request',
    },
    details: 'Media Engine initiates WebSocket connection to Agent Connect (TAC).',
    extendedDetails: 'The Twilio Media Engine initiates a secure WebSocket (WSS) connection to Agent Connect (TAC), the application logic layer that stitches together the AI conversation flow. ConversationRelay runs on the Media Engine (invoked by Studio), but TAC is the server-side application that receives the WSS connection and orchestrates all downstream AI components.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'mediaas',
      label: '101 Switching Protocols',
      type: 'response',
    },
    details: 'TAC accepts WebSocket upgrade for ConversationRelay protocol.',
    extendedDetails: 'Agent Connect (TAC) accepts the WebSocket upgrade request by responding with HTTP 101 Switching Protocols. The persistent bidirectional connection is now established, enabling TAC to receive real-time transcriptions from ConversationRelay and send AI-generated responses back to the Media Engine.',
  },

  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'stt',
      label: 'gRPC/WSS Audio Stream',
      type: 'request',
    },
    details: 'Media Engine establishes persistent audio stream to STT provider (Deepgram Nova-3).',
    extendedDetails: 'The Twilio Media Engine establishes a persistent audio streaming connection to the Speech-to-Text provider. In this case, using Deepgram Nova-3 via gRPC or WebSocket. Other providers like Amazon Transcribe or Google Cloud Speech-to-Text can be used. The stream carries raw PCM audio for real-time transcription.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'tts',
      label: 'WSS Session Initialization',
      type: 'request',
    },
    details: 'Media Engine initializes TTS session with provider (ElevenLabs Flash v2.5).',
    extendedDetails: 'The Twilio Media Engine initializes a Text-to-Speech session with the configured TTS provider. This example uses ElevenLabs Flash v2.5, but alternatives include Amazon Polly or Google Cloud Text-to-Speech. The session is prepared to receive text prompts and stream synthesized audio back to the caller.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['tac', 'memora'],
      label: 'Phase 4: Sierra Context Loading',
    },
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'memora',
      label: 'get_context',
      sublabel: 'caller_id: +614...',
      type: 'request',
    },
    details: 'TAC requests long-term conversation memory for caller.',
    extendedDetails: 'Agent Connect (TAC) queries the Conversation Memory (Memora) service to retrieve the caller\'s historical context. Using the caller ID as the lookup key, TAC requests previous interaction summaries, customer preferences, sentiment history, and any ongoing issues to provide personalized AI responses.',
  },
  {
    type: 'message',
    message: {
      from: 'memora',
      to: 'tac',
      label: 'User Profile & History',
      type: 'response',
    },
    details: 'Memora returns caller profile, preferences, and previous call summaries.',
    extendedDetails: 'Memora returns a comprehensive profile including the caller\'s name, account details, previous call summaries, interaction preferences, and historical sentiment trends. TAC uses this contextual data to enrich LLM prompts and enable continuity across multiple interactions.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['ue', 'tac'],
      label: 'Phase 5: Voice Interaction Loop',
    },
  },
  {
    type: 'message',
    message: {
      from: 'ue',
      to: 'mediaas',
      label: '"Where is my order?"',
      sublabel: '(RTP)',
      type: 'request',
    },
    details: 'Caller speaks query, transmitted as RTP audio packets.',
    extendedDetails: 'The caller speaks their query which is captured by the handset and transmitted as Real-time Transport Protocol (RTP) audio packets through the established media path. The audio is encoded using the negotiated codec (AMR-WB or Opus) and streamed to the Twilio Media Engine.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'stt',
      label: 'Binary Audio',
      sublabel: '(L16)',
      type: 'request',
    },
    details: 'Media Engine streams raw PCM audio to STT provider for transcription.',
    extendedDetails: 'The Twilio Media Engine converts the received RTP audio into raw PCM (Linear 16-bit) format and streams it to the Speech-to-Text provider. The audio is transmitted in real-time chunks to enable low-latency streaming transcription.',
  },
  {
    type: 'message',
    message: {
      from: 'stt',
      to: 'mediaas',
      label: 'JSON Transcription',
      sublabel: '"Where is my order?"',
      type: 'response',
    },
    details: 'STT provider returns final transcription (sub-300ms latency).',
    extendedDetails: 'The Speech-to-Text provider (Deepgram Nova-3, Amazon Transcribe, or Google Cloud Speech-to-Text) processes the audio stream and returns a JSON response containing the final transcription. Advanced models achieve sub-300ms latency with high accuracy, including punctuation and proper capitalization.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'tac',
      label: 'WebSocket: transcript_final',
      type: 'request',
    },
    details: 'Media Engine forwards transcription to TAC via ConversationRelay protocol.',
    extendedDetails: 'The Twilio Media Engine packages the transcription into a ConversationRelay protocol message (transcript_final event) and sends it to TAC via the established WebSocket connection. TAC is the application logic layer that receives these events and orchestrates the AI response pipeline.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'maestro',
      label: 'Forward for Analysis',
      sublabel: 'Passive: Intent, Sentiment',
      type: 'request',
    },
    details: 'TAC forwards transcript to Conversation Orchestrator (Maestro) for passive analysis.',
    extendedDetails: 'TAC forwards the transcription to the Conversation Orchestrator (Maestro), which passively analyzes the text — performing intent classification (e.g., Order_Status, Billing, Technical_Support) and sentiment tracking (positive, neutral, negative with confidence scores). Maestro observes and enriches the context without driving the conversation flow; TAC retains control of the response pipeline.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'llm',
      label: 'Inference Request',
      sublabel: 'History + Memory + New Input',
      type: 'request',
    },
    details: 'TAC sends enriched context to LLM (GPT-4.5 Turbo / Claude 3.7 Sonnet).',
    extendedDetails: 'TAC constructs a comprehensive prompt containing the conversation history, caller profile from Memora, current transcript, and Maestro\'s passive analysis insights. This enriched context is sent to the Large Language Model (GPT-4.5 Turbo or Claude 3.7 Sonnet) for generating an intelligent, contextual response.',
  },
  {
    type: 'message',
    message: {
      from: 'llm',
      to: 'tac',
      label: 'Tool Call: get_order_status',
      sublabel: '{ order_id: "ORD-9281" }',
      type: 'request',
    },
    details: 'LLM determines it needs live data and issues a tool call back to TAC.',
    extendedDetails: 'The LLM analyzes the caller\'s query ("Where is my order?") and determines it needs real-time order data to respond accurately. It issues a function/tool call (get_order_status) with the order ID extracted from the conversation context. TAC receives this tool call and acts as the execution layer.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'crm',
      label: 'Query Order Status',
      sublabel: 'GET /orders/ORD-9281',
      type: 'request',
    },
    details: 'TAC executes the tool call by querying the CRM for live order data.',
    extendedDetails: 'TAC receives the LLM\'s tool call and executes it against the CRM (Salesforce, HubSpot, or a custom API). It queries the order management system for real-time order status, shipping details, and estimated delivery date. TAC acts as the secure bridge between the LLM and external data sources.',
  },
  {
    type: 'message',
    message: {
      from: 'crm',
      to: 'tac',
      label: 'Order Data',
      sublabel: 'Status: In Transit, ETA: Apr 23',
      type: 'response',
    },
    details: 'CRM returns live order status and shipping details to TAC.',
    extendedDetails: 'The CRM returns a structured response containing the order status ("In Transit"), carrier tracking number, current location ("Richmond depot"), and estimated delivery date (April 23). TAC packages this as the tool call result for the LLM.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'llm',
      label: 'Tool Result',
      sublabel: '{ status: "in_transit", eta: "Apr 23" }',
      type: 'response',
    },
    details: 'TAC returns the CRM data to the LLM as the tool call result.',
    extendedDetails: 'TAC formats the CRM response into the tool call result schema expected by the LLM. The LLM now has real-time order data to formulate an accurate, personalized response — combining live CRM data with the caller\'s profile and conversation context.',
  },
  {
    type: 'message',
    message: {
      from: 'llm',
      to: 'tac',
      label: 'Response',
      sublabel: '"Hi John, it\'s at Richmond depot — arriving Apr 23."',
      type: 'response',
    },
    details: 'LLM generates a response enriched with live CRM data.',
    extendedDetails: 'With the tool call result in hand, the LLM generates a personalized response that includes the caller\'s name (from Memora), real-time order status, and estimated delivery date (from the CRM). This demonstrates the full tool-calling loop: LLM → TAC → CRM → TAC → LLM, enabling the AI to access live data without hardcoded integrations.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'mediaas',
      label: 'JSON: "prompt"',
      sublabel: '(Text)',
      type: 'request',
    },
    details: 'TAC sends text response to Media Engine for synthesis.',
    extendedDetails: 'TAC packages the LLM-generated text response into a JSON message and sends it back to the Twilio Media Engine via the ConversationRelay WebSocket. The message type is "prompt" indicating it requires Text-to-Speech synthesis.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'tts',
      label: 'Synthesize Request',
      sublabel: '(Text)',
      type: 'request',
    },
    details: 'Media Engine requests TTS synthesis from provider.',
    extendedDetails: 'The Twilio Media Engine sends the text prompt to the configured Text-to-Speech provider (ElevenLabs Flash v2.5, Amazon Polly, or Google Cloud Text-to-Speech) for audio synthesis. The provider uses advanced neural models to generate natural-sounding speech with appropriate prosody and emotion.',
  },
  {
    type: 'message',
    message: {
      from: 'tts',
      to: 'mediaas',
      label: 'Audio Buffer',
      sublabel: '(Streaming)',
      type: 'response',
    },
    details: 'TTS provider streams synthesized audio (sub-100ms first-token latency).',
    extendedDetails: 'The TTS provider streams synthesized audio back to the Media Engine using chunked streaming for minimal latency. Modern TTS engines like ElevenLabs Flash v2.5 achieve sub-100ms first-token latency, enabling near-instantaneous response to the caller. The audio is encoded in a format suitable for telephony.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'ue',
      label: 'Audio',
      sublabel: '(RTP)',
      type: 'response',
    },
    details: 'Media Engine encapsulates TTS audio into RTP packets for caller.',
    extendedDetails: 'The Twilio Media Engine encapsulates the synthesized audio into RTP packets using the negotiated codec (AMR-WB or Opus). These packets are transmitted through the established media path to the caller\'s handset, completing the voice interaction loop.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['mediaas', 'tac'],
      label: 'Phase 6: Escalation Decision',
    },
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'cintel',
      label: 'Forward for Analysis',
      sublabel: 'Dual-Channel Audio Stream',
      type: 'request',
    },
    details: 'Media Engine forwards conversation audio to Conversation Intelligence for real-time analysis.',
    extendedDetails: 'The Twilio Media Engine streams a copy of the ongoing conversation audio to Conversation Intelligence (CINTEL) for real-time monitoring. CINTEL performs continuous transcription, sentiment tracking, intent classification, and topic extraction on the AI-customer interaction.',
  },
  {
    type: 'message',
    message: {
      from: 'cintel',
      to: 'cintel',
      label: 'Analyze Sentiment & Intent',
      sublabel: 'Real-time NLU',
      type: 'request',
    },
    details: 'CINTEL performs real-time sentiment analysis and detects escalation triggers.',
    extendedDetails: 'Conversation Intelligence processes the streamed audio in real-time: generating a live transcript, classifying discussion topics, and tracking sentiment shifts. When the sentiment score falls below the configured threshold (e.g., -0.8 indicating high frustration) or detects a request beyond AI capabilities, CINTEL flags the interaction for escalation.',
  },
  {
    type: 'message',
    message: {
      from: 'cintel',
      to: 'memora',
      label: 'Push Analysis + Escalation Flag',
      sublabel: 'Sentiment: -0.8 | Intent: escalate',
      type: 'request',
    },
    details: 'CINTEL pushes analysis results and escalation flag to Conversation Memory.',
    extendedDetails: 'CINTEL persists its analysis — sentiment score, intent classification, key topics, and transcript — to Memora against the customer profile. Critically, it also writes an escalation flag indicating the interaction requires human intervention, triggering downstream notification.',
  },
  {
    type: 'message',
    message: {
      from: 'memora',
      to: 'tac',
      label: 'Escalation Notification',
      sublabel: 'Sentiment Threshold Exceeded (-0.8)',
      type: 'request',
    },
    details: 'Memora notifies TAC of the escalation flag from Conversation Intelligence.',
    extendedDetails: 'Conversation Memory (Memora) relays the escalation flag to Agent Connect (TAC). TAC receives the notification along with the enriched context — sentiment score, intent, transcript summary — and initiates the warm transfer process to a human agent.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['tac', 'studio'],
      label: 'Phase 7: Human Handoff & Task Routing',
    },
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'memora',
      label: 'Push Session Context',
      sublabel: 'Interaction ID',
      type: 'request',
    },
    details: 'TAC pushes complete conversation context to Memora.',
    extendedDetails: 'Agent Connect (TAC) pushes the complete session context — transcript, caller profile, sentiment analysis, and AI-generated summary — to Memora. This data will be packaged and returned to Studio for task creation.',
  },
  {
    type: 'message',
    message: {
      from: 'tac',
      to: 'studio',
      label: 'Return Handoff Payload',
      sublabel: 'Context + Routing Attributes',
      type: 'response',
    },
    details: 'TAC returns enriched handoff payload (context, intent, sentiment, routing skill) to Studio.',
    extendedDetails: 'Agent Connect packages the session context, caller profile, AI-generated summary, intent classification, sentiment score, and recommended routing_skill into a structured JSON payload. This is returned to Twilio Studio, which orchestrates the next step of task creation via TaskRouter.',
  },
  {
    type: 'message',
    message: {
      from: 'studio',
      to: 'crm',
      label: 'Push Interaction Data',
      sublabel: 'Context + Escalation Summary',
      type: 'request',
    },
    details: 'Studio pushes AI interaction summary and escalation context to the CRM.',
    extendedDetails: 'Twilio Studio pushes the enriched handoff payload — including the AI conversation summary, sentiment score, intent classification, and escalation reason — back to the CRM. This creates or updates a case record so the human agent (and future interactions) have full visibility into what happened during the AI portion of the call.',
  },
  {
    type: 'message',
    message: {
      from: 'studio',
      to: 'taskrouter',
      label: 'Create Task',
      sublabel: 'Attributes JSON (from TAC)',
      type: 'request',
    },
    details: 'Studio creates TaskRouter task using the enriched attributes returned by TAC.',
    extendedDetails: 'Twilio Studio receives the handoff payload from TAC and creates a Task in Twilio TaskRouter with comprehensive JSON attributes: customer_id, intent (e.g., "billing"), sentiment ("frustrated"), memora_sid for context retrieval, and routing_skill (e.g., "premium_support"). Studio acts as the orchestration layer, keeping task creation within the Twilio platform.',
  },
  {
    type: 'message',
    message: {
      from: 'taskrouter',
      to: 'taskrouter',
      label: 'Workflow Evaluation',
      sublabel: 'Queue Assignment',
      type: 'request',
    },
    details: 'TaskRouter evaluates workflow rules and assigns task to appropriate queue.',
    extendedDetails: 'TaskRouter\'s workflow engine evaluates the task attributes against configured rules. Based on sentiment="frustrated" and routing_skill="premium_support", it may escalate the priority and assign the task to a specialized queue, positioning it ahead of routine inquiries.',
  },
  {
    type: 'message',
    message: {
      from: 'taskrouter',
      to: 'flex',
      label: 'Create Reservation',
      sublabel: 'Worker: Alice',
      type: 'request',
    },
    details: 'TaskRouter creates reservation for available agent with matching skills.',
    extendedDetails: 'TaskRouter identifies an available agent (Alice) in Sydney who possesses the required "premium_support" skill and is in "Available" state. It creates a Reservation, assigning the task to Alice and notifying the Flex UI of the incoming interaction.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['flex', 'supernet'],
      label: 'Phase 8: Agent Acceptance & Contextual Awareness',
    },
  },
  {
    type: 'message',
    message: {
      from: 'flex',
      to: 'taskrouter',
      label: 'Accept Reservation',
      type: 'request',
    },
    details: 'Agent Alice accepts the incoming reservation in the Flex UI.',
    extendedDetails: 'Agent Alice sees the incoming reservation notification in the Flex UI and clicks to accept it. This acceptance triggers the contextual awareness pipeline — Flex fetches conversation context from Memora to brief the agent before the conference is established.',
  },
  {
    type: 'message',
    message: {
      from: 'flex',
      to: 'memora',
      label: 'Fetch memora_sid Data',
      type: 'request',
    },
    details: 'Flex UI requests full context from Memora using memora_sid from task attributes.',
    extendedDetails: 'The Twilio Flex Agent UI extracts the memora_sid from the task attributes and queries Conversation Memory (Memora) directly to fetch the complete conversation context — transcript, AI summary, sentiment trajectory, and caller profile — so the agent is fully briefed before speaking with the customer.',
  },
  {
    type: 'message',
    message: {
      from: 'memora',
      to: 'flex',
      label: 'Inject Transcript & Summary',
      sublabel: 'Real-time Context',
      type: 'response',
    },
    details: 'Memora provides Flex with full AI transcript and intelligent summary for agent briefing.',
    extendedDetails: 'Conversation Memory (Memora) returns the complete AI conversation transcript, an AI-generated summary, sentiment trajectory, and caller profile to the Flex UI. The agent sees contextual information like: "John is calling about Order #123. AI explained the delay, but John remains unhappy about the delivery date." This eliminates the need for the agent to ask "How can I help you?"',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['flex', 'supernet'],
      label: 'Phase 9: Conference Bridging',
    },
  },
  {
    type: 'message',
    message: {
      from: 'taskrouter',
      to: 'mediaas',
      label: 'Create Conference',
      sublabel: 'Terminate Relay, Bridge A-Leg',
      type: 'request',
    },
    details: 'TaskRouter instructs Media Engine to terminate AI relay and create a multi-party conference.',
    extendedDetails: 'Upon reservation acceptance, TaskRouter sends instructions to the Twilio Media Engine to gracefully terminate the ConversationRelay WebSocket connection (ending the AI interaction) and create a new Conference resource on the Media Engine. The customer\'s existing A-Leg (PSTN/RTP) is placed into this conference as the first participant.',
  },
  {
    type: 'message',
    message: {
      from: 'flex',
      to: 'mediaas',
      label: 'WebRTC Connect',
      sublabel: 'ICE/DTLS-SRTP (Twilio JS SDK)',
      type: 'request',
    },
    details: 'Flex agent connects to conference via WebRTC using the Twilio Voice JS SDK.',
    extendedDetails: 'Agent Alice\'s Flex browser client uses the Twilio Voice JavaScript SDK to establish a WebRTC connection to the Twilio Media Engine. The SDK performs ICE candidate negotiation and DTLS-SRTP key exchange, creating a secure, low-latency media path from the agent\'s browser directly to the Media Engine. This is the B-Leg of the call.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'flex',
      label: 'WebRTC Connected',
      sublabel: 'Agent Joined Conference',
      type: 'response',
    },
    details: 'Media Engine confirms agent\'s WebRTC leg is connected to the conference.',
    extendedDetails: 'The Twilio Media Engine confirms the WebRTC session is established and adds the agent as the second participant in the conference. The Media Engine now bridges audio between the customer\'s RTP leg (A-Leg) and the agent\'s WebRTC leg (B-Leg) within the conference, handling any necessary codec transcoding between AMR-WB/Opus (PSTN) and Opus (WebRTC).',
  },
  {
    type: 'message',
    message: {
      from: 'ue',
      to: 'flex',
      label: 'Conference Audio',
      sublabel: '(RTP ↔ Media Engine ↔ WebRTC)',
      type: 'request',
    },
    details: 'Bidirectional audio bridged on Twilio Media Engine conference between PSTN caller and WebRTC agent.',
    extendedDetails: 'The conference is now fully established on the Twilio Media Engine. The customer\'s RTP audio (A-Leg, PSTN) and Agent Alice\'s WebRTC audio (B-Leg, browser) are mixed within the conference. The Media Engine handles all media bridging, codec transcoding, and mixing — enabling the Richmond caller and Sydney agent to converse seamlessly. The agent has full conversation context and sentiment insights from the AI interaction.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['mediaas', 'memora'],
      label: 'Phase 10: Real-Time Conversation Intelligence',
    },
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 'cintel',
      label: 'Stream Conference Audio',
      sublabel: 'Dual-Channel PCM',
      type: 'request',
    },
    details: 'Media Engine streams conference audio to Conversation Intelligence for real-time analysis.',
    extendedDetails: 'During the live agent-customer conversation, the Twilio Media Engine forks a copy of the dual-channel conference audio (caller + agent) and streams it to Conversation Intelligence (CINTEL) for real-time monitoring and analysis. This enables continuous observation without interrupting the call.',
  },
  {
    type: 'message',
    message: {
      from: 'supernet',
      to: 'cintel',
      label: 'Analyze Call',
      sublabel: 'Transcription, Topics, Sentiment',
      type: 'request',
    },
    details: 'Super Network forwards the conference audio to CINTEL for real-time analysis of the agent-customer call.',
    extendedDetails: 'The Twilio Super Network routes a copy of the conference audio stream to Conversation Intelligence (CINTEL) for real-time processing: generating a live transcript, classifying discussion topics (e.g., billing dispute, refund request, escalation), tracking sentiment shifts for both the caller and agent, and detecting key moments such as hold events, resolution offers, or compliance phrases.',
  },
  {
    type: 'message',
    message: {
      from: 'cintel',
      to: 'memora',
      label: 'Update Customer Profile',
      sublabel: 'Events, Traits, Observations',
      type: 'request',
    },
    details: 'CINTEL pushes call observations into Conversation Memory to enrich the customer profile.',
    extendedDetails: 'As the call progresses, CINTEL continuously pushes structured observations to Memora: new events (e.g., "agent_resolved_billing_dispute"), updated traits (e.g., loyalty_tier, preferred_channel), sentiment trajectory, topic summaries, and key quotes. These are persisted against the customer\'s profile, building a rich longitudinal record that informs future AI and agent interactions.',
  },
  {
    type: 'note',
    note: {
      position: 'span',
      participants: ['flex', 's3'],
      label: 'Phase 11: Post-Call Processing',
    },
  },
  {
    type: 'message',
    message: {
      from: 'flex',
      to: 'memora',
      label: 'Log Agent Resolution',
      sublabel: 'Notes + Disposition',
      type: 'request',
    },
    details: 'Agent logs resolution notes and outcome to Memora for future context.',
    extendedDetails: 'After the call concludes, Agent Alice enters resolution notes, disposition codes, and the outcome into the Flex UI. These notes are automatically logged to Memora against the customer\'s profile, enriching future AI and human interactions with full context continuity.',
  },
  {
    type: 'message',
    message: {
      from: 'mediaas',
      to: 's3',
      label: 'Push Call Recording',
      sublabel: 'WAV / MP3',
      type: 'request',
    },
    details: 'Call recording is exported from the Media Engine to AWS S3.',
    extendedDetails: 'The complete call recording (both the AI and agent segments) is exported from the Twilio Media Engine. Depending on the customer\'s configuration, the recording can be pushed to a third-party provider or stored in AWS S3 for compliance, quality assurance, and training purposes. The recording is linked to the Memora interaction record via the Conversation ID.',
  },
];

// Build interaction map from steps
steps.forEach((step) => {
  if (step.type === 'message' && step.message) {
    const { from, to } = step.message;
    if (!participantInteractions[from]) participantInteractions[from] = [];
    if (!participantInteractions[to]) participantInteractions[to] = [];
    if (!participantInteractions[from].includes(to)) participantInteractions[from].push(to);
    if (!participantInteractions[to].includes(from)) participantInteractions[to].push(from);
  }
});

export function SequenceDiagram() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('sequence');
  const [enabledOptional, setEnabledOptional] = useState<Record<string, boolean>>({});
  const diagramRef = useRef<HTMLDivElement>(null);

  const visibleSteps = steps.filter((s) => !s.optional || enabledOptional[s.optional]);
  const toggleOptional = (id: string) =>
    setEnabledOptional((prev) => ({ ...prev, [id]: !prev[id] }));

  // Pinch-to-zoom
  const handleWheel = useCallback((e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = -e.deltaY * 0.005;
      setZoomLevel((prev) => Math.min(2, Math.max(0.6, prev + delta)));
    }
  }, []);

  useEffect(() => {
    const el = diagramRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  // Touch pinch-to-zoom
  const lastTouchDist = useRef<number | null>(null);
  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (lastTouchDist.current !== null) {
        const delta = (dist - lastTouchDist.current) * 0.005;
        setZoomLevel((prev) => Math.min(2, Math.max(0.6, prev + delta)));
      }
      lastTouchDist.current = dist;
    }
  }, []);
  const handleTouchEnd = useCallback(() => {
    lastTouchDist.current = null;
  }, []);

  useEffect(() => {
    const el = diagramRef.current;
    if (!el) return;
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd);
    return () => {
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
    };
  }, [handleTouchMove, handleTouchEnd]);

  // Keyboard left/right navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentStep((prev) => Math.min(prev + 1, visibleSteps.length - 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentStep((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visibleSteps.length]);

  // Clamp currentStep if visible list shrinks (user toggled off an optional layer).
  useEffect(() => {
    if (currentStep > visibleSteps.length - 1) {
      setCurrentStep(Math.max(0, visibleSteps.length - 1));
    }
  }, [visibleSteps.length, currentStep]);

  const handlePlay = () => {
    if (currentStep >= visibleSteps.length - 1) {
      setCurrentStep(0);
    }
    setIsPlaying(true);
  };

  const handlePause = () => {
    setIsPlaying(false);
  };

  const handleReset = () => {
    setCurrentStep(0);
    setIsPlaying(false);
  };

  const handleNext = () => {
    if (currentStep < visibleSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(prev + 0.2, 2));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => Math.max(prev - 0.2, 0.6));
  };

  const handleStepClick = (stepIndex: number) => {
    setSelectedStep(stepIndex);
  };

  const handleCloseModal = () => {
    setSelectedStep(null);
  };

  // Auto-play logic
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isPlaying && currentStep < visibleSteps.length - 1) {
      interval = setInterval(() => {
        setCurrentStep((prev) => {
          if (prev >= visibleSteps.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 2000);
    } else if (currentStep >= visibleSteps.length - 1) {
      setIsPlaying(false);
    }
    return () => clearInterval(interval);
  }, [isPlaying, currentStep, visibleSteps.length]);

  // Auto-scroll to keep current step visible
  useEffect(() => {
    const el = diagramRef.current;
    if (!el) return;
    const yPosition = currentStep * 50 * zoomLevel;
    const headerOffset = 120 * zoomLevel;
    const targetScroll = yPosition - el.clientHeight / 2 + headerOffset;
    el.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
  }, [currentStep, zoomLevel]);

  const getParticipantPosition = (id: string) => {
    const index = participants.findIndex((p) => p.id === id);
    return index;
  };

  const currentStepData = visibleSteps[currentStep];
  const currentDetails = currentStepData?.details || '';
  const selectedStepData = selectedStep !== null ? visibleSteps[selectedStep] : null;

  return (
    <div
      className="w-full h-full flex flex-col bg-[#0A1628] overflow-hidden relative"
      style={{ aspectRatio: '16/9', fontFamily: 'Space Grotesk, sans-serif' }}
    >
      {/* Header */}
      <div className="px-12 py-6 flex items-start justify-between border-b border-[#F22F46]/20">
        <div>
          <h1 className="text-3xl text-white mb-1">
            Voice AI Architecture <span className="text-[#F22F46]">2026</span>
          </h1>
          <p className="text-sm text-white/60">Twilio ConversationRelay + Sierra AI Stack + 3rd Party ASR/TTS</p>
        </div>
        <div className="flex items-center gap-4">
          <ViewModeSwitcher mode={viewMode} onChange={setViewMode} />
          {viewMode === 'sequence' && (
            <>
              <div className="flex items-center gap-2">
                {OPTIONAL_GROUPS.map((g) => {
                  const on = !!enabledOptional[g.id];
                  return (
                    <button
                      key={g.id}
                      onClick={() => toggleOptional(g.id)}
                      title={g.description}
                      className="px-2.5 py-1 rounded-md text-xs border transition-colors"
                      style={{
                        backgroundColor: on ? '#F22F4620' : '#121E33',
                        borderColor: on ? '#F22F46' : '#F22F4640',
                        color: on ? '#FFFFFF' : '#FFFFFF99',
                      }}
                    >
                      {on ? '− ' : '+ '}{g.label}
                    </button>
                  );
                })}
              </div>
              <div className="text-white/60 text-sm">
                Step <span className="text-[#F22F46] font-semibold">{currentStep + 1}</span> / {visibleSteps.length}
              </div>
            </>
          )}
        </div>
      </div>

      {/* View Content */}
      {viewMode === 'architecture' ? (
        <div className="flex-1 overflow-hidden">
          <ArchitectureView />
        </div>
      ) : viewMode === 'explanation' ? (
        <div className="flex-1 overflow-hidden">
          <ExplanationView />
        </div>
      ) : (
      <>
      {/* Diagram Area */}
      <div className="flex-1 overflow-auto px-12 relative" ref={diagramRef}>
        {/* Sticky Participants Header */}
        <div className="sticky top-0 z-20 bg-[#0A1628] pt-8 pb-4">
          <div 
            className="flex justify-between relative" 
            style={{ 
              transform: `scale(${zoomLevel})`, 
              transformOrigin: 'top left',
              width: `${Math.max(100, 100 / zoomLevel)}%`
            }}
          >
            {participants.map((participant, index) => (
              <div
                key={participant.id}
                className="flex flex-col items-center"
                style={{ width: `${100 / participants.length}%` }}
              >
                <motion.div
                  className="rounded-xl border-2 px-3 py-3 text-center cursor-pointer transition-all"
                  style={{
                    width: '90px',
                    height: '70px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    borderColor: participant.isThirdParty ? '#10B981' : '#F22F46',
                    backgroundColor: participant.isThirdParty ? '#064E3B' : '#121E33',
                  }}
                  whileHover={{ 
                    scale: 1.05, 
                    borderColor: participant.isThirdParty ? '#34D399' : '#FF4961' 
                  }}
                  onClick={() => setSelectedParticipant(participant)}
                >
                  <div className="text-white text-[10px] font-medium leading-tight whitespace-pre-line">
                    {participant.label}
                  </div>
                  {participant.sublabel && (
                    <div className="text-white/50 text-[8px] mt-1 whitespace-pre-line">{participant.sublabel}</div>
                  )}
                </motion.div>
              </div>
            ))}
          </div>
        </div>

        {/* Lifelines Container */}
        <div 
          className="relative pt-4 pb-8" 
          style={{ 
            transform: `scale(${zoomLevel})`, 
            transformOrigin: 'top left',
            width: `${Math.max(100, 100 / zoomLevel)}%`
          }}
        >
          <div className="flex justify-between absolute top-0 left-0 right-0" style={{ height: `${visibleSteps.length * 50}px` }}>
            {participants.map((participant, index) => (
              <div
                key={`lifeline-${participant.id}`}
                className="flex justify-center"
                style={{ width: `${100 / participants.length}%` }}
              >
                <div className="w-[2px] bg-[#F22F46]/30 h-full" />
              </div>
            ))}
          </div>

          {/* Messages and Notes */}
          <div className="relative">
            {visibleSteps.map((step, stepIndex) => {
              if (stepIndex > currentStep) return null;

              const yPosition = stepIndex * 50;

            if (step.type === 'note' && step.note) {
              const firstParticipantIndex = getParticipantPosition(step.note.participants[0]);
              const lastParticipantIndex = getParticipantPosition(
                step.note.participants[step.note.participants.length - 1]
              );

              const leftPercent = (firstParticipantIndex / participants.length) * 100;
              const widthPercent = ((lastParticipantIndex - firstParticipantIndex + 1) / participants.length) * 100;

              return (
                <motion.div
                  key={stepIndex}
                  className="absolute cursor-pointer"
                  style={{
                    top: `${yPosition}px`,
                    left: 0,
                    width: '100%',
                  }}
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  onClick={() => handleStepClick(stepIndex)}
                >
                  <div className="bg-gradient-to-r from-[#1E40AF]/20 via-[#3B82F6]/30 to-[#1E40AF]/20 border-t-2 border-b-2 border-[#3B82F6] px-4 py-2 text-center">
                    <div className="text-[#93C5FD] text-[11px] font-bold tracking-wide uppercase">
                      {step.note.label}
                    </div>
                  </div>
                </motion.div>
              );
            }

            if (step.type === 'message' && step.message) {
              const fromIndex = getParticipantPosition(step.message.from);
              const toIndex = getParticipantPosition(step.message.to);
              const isReverse = fromIndex > toIndex;

              // Calculate center positions for each participant
              const fromCenter = ((fromIndex + 0.5) / participants.length) * 100;
              const toCenter = ((toIndex + 0.5) / participants.length) * 100;

              const leftPercent = Math.min(fromCenter, toCenter);
              const widthPercent = Math.abs(toCenter - fromCenter);

              return (
                <motion.div
                  key={stepIndex}
                  className="absolute cursor-pointer"
                  style={{
                    top: `${yPosition}px`,
                    left: `${leftPercent}%`,
                    width: `${widthPercent}%`,
                  }}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3 }}
                  onClick={() => handleStepClick(stepIndex)}
                >
                  <div className="relative flex items-center">
                    {/* Arrow Line */}
                    <motion.div
                      className="h-[2px] flex-1 relative"
                      style={{
                        backgroundColor: '#F22F46',
                        transformOrigin: isReverse ? 'right' : 'left',
                      }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.5 }}
                    />
                    {/* Arrow Head */}
                    <div
                      className="absolute"
                      style={{
                        [isReverse ? 'left' : 'right']: '-6px',
                        top: '50%',
                        transform: `translateY(-50%) rotate(${isReverse ? '180deg' : '0deg'})`,
                      }}
                    >
                      <div
                        className="w-0 h-0"
                        style={{
                          borderTop: '5px solid transparent',
                          borderBottom: '5px solid transparent',
                          borderLeft: '10px solid #F22F46',
                        }}
                      />
                    </div>

                    {/* Label - Centered on line */}
                    <div
                      className="absolute bg-[#121E33] border border-[#F22F46]/40 px-2.5 py-1.5 rounded-lg text-[10px] whitespace-nowrap shadow-lg"
                      style={{
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                      }}
                    >
                      <div className="font-semibold text-white">{step.message.label}</div>
                      {step.message.sublabel && (
                        <div className="text-white/60 text-[9px] mt-0.5">{step.message.sublabel}</div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            }

              return null;
            })}
          </div>
        </div>
      </div>

      {/* Details Panel */}
      <div className="bg-[#121E33]/50 border-t border-[#F22F46]/20 px-12 py-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="text-sm text-white/80 min-h-[40px]"
          >
            {currentDetails && (
              <div>
                <span className="text-[#F22F46] font-semibold">Details:</span> {currentDetails}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Controls */}
      <div className="bg-[#0A1628] border-t border-[#F22F46]/20 px-12 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={handleReset}
            className="p-2.5 rounded-lg bg-[#121E33] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all"
            aria-label="Reset"
          >
            <RotateCcw className="w-5 h-5 text-white" />
          </button>
          <button
            onClick={handlePrev}
            disabled={currentStep === 0}
            className="p-2.5 rounded-lg bg-[#121E33] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-[#F22F46]/30 disabled:hover:bg-[#121E33]"
            aria-label="Previous"
          >
            <ChevronLeft className="w-5 h-5 text-white" />
          </button>
          {isPlaying ? (
            <button
              onClick={handlePause}
              className="p-2.5 rounded-lg bg-[#F22F46] hover:bg-[#FF4961] transition-all shadow-lg shadow-[#F22F46]/20"
              aria-label="Pause"
            >
              <Pause className="w-5 h-5 text-white" />
            </button>
          ) : (
            <button
              onClick={handlePlay}
              className="p-2.5 rounded-lg bg-[#F22F46] hover:bg-[#FF4961] transition-all shadow-lg shadow-[#F22F46]/20"
              aria-label="Play"
            >
              <Play className="w-5 h-5 text-white" />
            </button>
          )}
          <button
            onClick={handleNext}
            disabled={currentStep >= visibleSteps.length - 1}
            className="p-2.5 rounded-lg bg-[#121E33] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-[#F22F46]/30 disabled:hover:bg-[#121E33]"
            aria-label="Next"
          >
            <ChevronRight className="w-5 h-5 text-white" />
          </button>
          
          {/* Zoom Controls */}
          <div className="h-8 w-[2px] bg-[#F22F46]/20 mx-2" />
          <button
            onClick={handleZoomOut}
            className="p-2.5 rounded-lg bg-[#121E33] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-5 h-5 text-white" />
          </button>
          <div className="text-white/60 text-sm min-w-[50px] text-center">
            {Math.round(zoomLevel * 100)}%
          </div>
          <button
            onClick={handleZoomIn}
            className="p-2.5 rounded-lg bg-[#121E33] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="flex-1 mx-8">
          <div className="h-1.5 bg-[#121E33] rounded-full overflow-hidden border border-[#F22F46]/20">
            <motion.div
              className="h-full bg-[#F22F46]"
              initial={{ width: '0%' }}
              animate={{ width: `${((currentStep + 1) / visibleSteps.length) * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>

        <div className="text-sm text-white/60">
          {currentStep >= visibleSteps.length - 1 ? (
            <span className="text-[#F22F46]">Complete</span>
          ) : (
            'In Progress'
          )}
        </div>
      </div>

      {/* Step Detail Drawer */}
      <AnimatePresence>
        {selectedStepData && viewMode === 'sequence' && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-end bg-transparent pointer-events-auto"
            onClick={handleCloseModal}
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
                <div className="text-[#F22F46] font-semibold text-sm">
                  Step {selectedStep! + 1} of {visibleSteps.length}
                </div>
                <button
                  onClick={handleCloseModal}
                  className="p-2 rounded-lg bg-[#0A1628] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all"
                  aria-label="Close"
                >
                  <X className="w-5 h-5 text-white" />
                </button>
              </div>

              {/* Drawer Content */}
              <div className="p-6">
                {selectedStepData.type === 'note' && selectedStepData.note && (
                  <div>
                    <h2 className="text-2xl text-white font-bold mb-4">
                      {selectedStepData.note.label}
                    </h2>
                    <div className="text-white/70 text-base leading-relaxed">
                      Phase separator indicating a new stage in the call flow.
                    </div>
                  </div>
                )}

                {selectedStepData.type === 'message' && selectedStepData.message && (
                  <div>
                    <h2 className="text-2xl text-white font-bold mb-2">
                      {selectedStepData.message.label}
                    </h2>
                    {selectedStepData.message.sublabel && (
                      <div className="text-white/60 text-sm mb-6">
                        {selectedStepData.message.sublabel}
                      </div>
                    )}
                    
                    <div className="mb-6 flex flex-col gap-3 text-sm bg-[#0A1628] p-4 rounded-xl border border-[#F22F46]/10">
                      <div className="flex items-center gap-3">
                        <span className="text-white/50 w-10">From:</span>
                        <span className="text-white font-medium">
                          {participants.find(p => p.id === selectedStepData.message!.from)?.label || selectedStepData.message.from}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-white/50 w-10">To:</span>
                        <span className="text-white font-medium">
                          {participants.find(p => p.id === selectedStepData.message!.to)?.label || selectedStepData.message.to}
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5 mb-6">
                      <div className="text-[#F22F46] font-semibold text-sm mb-3">Summary</div>
                      <div className="text-white/90 text-sm leading-relaxed">
                        {selectedStepData.details}
                      </div>
                    </div>

                    {selectedStepData.extendedDetails && (
                      <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5">
                        <div className="text-[#F22F46] font-semibold text-sm mb-3">Technical Details</div>
                        <div className="text-white/80 text-sm leading-relaxed">
                          {selectedStepData.extendedDetails}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Participant Detail Drawer */}
      <AnimatePresence>
        {selectedParticipant && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-end bg-transparent pointer-events-auto"
            onClick={() => setSelectedParticipant(null)}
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
              <div className="sticky top-0 bg-[#121E33]/95 backdrop-blur z-10 border-b border-[#F22F46]/20 p-6 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedParticipant.isThirdParty ? '#10B981' : '#F22F46' }} />
                  <div className="text-white/60 text-sm">{selectedParticipant.isThirdParty ? '3rd-Party Provider' : 'System Component'}</div>
                </div>
                <button onClick={() => setSelectedParticipant(null)} className="p-2 rounded-lg bg-[#0A1628] border border-[#F22F46]/30 hover:border-[#F22F46] hover:bg-[#1a2942] transition-all" aria-label="Close">
                  <X className="w-5 h-5 text-white" />
                </button>
              </div>
              <div className="p-6">
                <h2 className="text-2xl text-white mb-1" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{selectedParticipant.label.replace(/\\n/g, ' ')}</h2>
                {selectedParticipant.sublabel && <div className="text-white/50 text-sm mb-6">{selectedParticipant.sublabel.replace(/\\n/g, ' ')}</div>}
                {selectedParticipant.description && (
                  <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5 mb-6">
                    <div className="text-[#F22F46] text-sm mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Function</div>
                    <div className="text-white/90 text-sm leading-relaxed">{selectedParticipant.description}</div>
                  </div>
                )}
                {selectedParticipant.extendedDetails && (
                  <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5 mb-6">
                    <div className="text-[#F22F46] text-sm mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Technical Details</div>
                    <div className="text-white/80 text-sm leading-relaxed">{selectedParticipant.extendedDetails}</div>
                  </div>
                )}
                <div className="bg-[#0A1628] border border-[#F22F46]/20 rounded-xl p-5">
                  <div className="text-[#F22F46] text-sm mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Interacts With</div>
                  <div className="flex flex-col gap-2">
                    {(participantInteractions[selectedParticipant.id] || []).map((otherId) => {
                      const otherP = participants.find((p) => p.id === otherId);
                      if (!otherP) return null;
                      return (
                        <button key={otherId} className="flex items-center gap-2 text-sm text-white/70 hover:text-white transition-colors text-left" onClick={() => setSelectedParticipant(otherP)}>
                          <span className="text-[#F22F46]">&harr;</span>
                          <span>{otherP.label.replace(/\\n/g, ' ')}</span>
                          {otherP.sublabel && <span className="text-white/40 text-xs">{otherP.sublabel.replace(/\\n/g, ' ')}</span>}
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
      </>
      )}

      {/* Footer */}
      <div className="px-12 py-3 border-t border-[#F22F46]/10">
        <p className="text-[10px] text-white/40">©2026 Twilio Inc. All rights reserved</p>
      </div>
    </div>
  );
}