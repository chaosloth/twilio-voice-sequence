This architecture illustrates a state-of-the-art Voice AI deployment as of 2026. It combines the 3GPP/IMS mobile standard for the "A-Leg" origin with Twilio ConversationRelay, leveraging the Sierra AI platform for orchestration and best-in-class third-party ASR (Deepgram) and TTS (ElevenLabs).

End-to-End Sequence: Richmond Mobile to Sierra AI Stack
Code snippet
sequenceDiagram
    autonumber
    participant UE as Handset (Richmond, VIC)<br>3GPP User Equipment
    participant IMS as Carrier IMS Core<br>(P-CSCF / S-CSCF)
    participant SuperNet as Twilio Super Network<br>(AU1 Gateway)
    participant Studio as Twilio Studio Flow
    participant MediaAS as Twilio Media Server
    participant Deepgram as ASR (Deepgram)
    participant ElevenLabs as TTS (ElevenLabs)
    
    box "Business Application Server (Sierra Stack)" #f9f9f9
    participant Maestro as Conversation Orchestrator<br>(FKA Maestro)
    participant Memora as Conversation Memory<br>(FKA Memora)
    participant CINTEL as Conversation Intelligence<br>(CINTEL)
    participant TAC as Agent Connect<br>(TAC)
    end
    
    participant LLM as LLM Engine<br>(e.g., GPT-4o)

    Note over UE, IMS: **--- Phase 1: 3GPP / IMS Signaling (A-Leg) ---**
    UE->>IMS: SIP INVITE (SDP: AMR-WB, Opus)
    IMS->>UE: 100 Trying
    IMS->>SuperNet: SIP INVITE (To: Sydney Number)
    SuperNet-->>IMS: 100 Trying
    SuperNet->>Studio: Trigger Studio Flow Webhook

    Note over Studio, MediaAS: **--- Phase 2: Studio & Relay Initialization ---**
    Studio->>MediaAS: Execute <Connect><ConversationRelay>
    Note right of Studio: Attributes: transcriptionProvider="deepgram",<br>ttsProvider="elevenlabs", attributes={...}

    Note over MediaAS, Maestro: **--- Phase 3: WebSocket & Provider Handshake ---**
    MediaAS->>Maestro: WSS Handshake (Upgrade)
    Maestro-->>MediaAS: 101 Switching Protocols
    
    par Provider Streams (Media Server Hub)
        MediaAS->>Deepgram: gRPC/WSS Audio Stream
        MediaAS->>ElevenLabs: WSS Session Initialization
    end

    Note over Maestro, Memora: **--- Phase 4: Sierra Context Loading ---**
    Maestro->>Memora: get_context(caller_id: +614...)
    Memora-->>Maestro: Returns User Profile & History

    Note over UE, Maestro: **--- Phase 5: Voice Interaction Loop ---**
    UE->>MediaAS: "Where is my order?" (RTP)
    MediaAS->>Deepgram: Binary Audio (L16)
    Deepgram-->>MediaAS: JSON Transcription ("Where is my order?")
    MediaAS->>Maestro: WebSocket: transcript_final
    
    par Sierra Parallel Processing
        Maestro->>CINTEL: Analyze Text (Intent: Order_Status, Sentiment: Neutral)
        Maestro->>LLM: Inference Request (History + Memory + New Input)
    end
    
    LLM-->>Maestro: Response: "Hi John, it's in Richmond."
    Maestro->>MediaAS: JSON: "prompt" (Text)
    MediaAS->>ElevenLabs: Synthesize Request (Text)
    ElevenLabs-->>MediaAS: Audio Buffer (Streaming)
    MediaAS->>UE: Audio (RTP)

    Note over UE, SuperNet: **--- Phase 6: Call Answer & Completion ---**
    MediaAS->>SuperNet: AI Ready (Signal SIP Answer)
    SuperNet->>IMS: SIP 200 OK
    IMS->>UE: SIP 200 OK
    UE->>IMS: SIP ACK
    IMS->>SuperNet: SIP ACK

    Note over Maestro, TAC: **--- Phase 7: Escalation (If Required) ---**
    CINTEL->>Maestro: Flag (Escalation Needed)
    Maestro->>TAC: initiate_agent_connect
    TAC-->>Maestro: Agent Ready (Bridge Call)
1. Deep Technical Breakdown: SIP & 3GPP (The A-Leg)
The call begins at the User Equipment (UE) in Richmond.

SIP INVITE: The handset generates an INVITE to the P-CSCF (Proxy-Call Session Control Function). In 2026, we assume VoNR (Voice over New Radio) or VoLTE.

IMS Core: The S-CSCF (Serving-CSCF) manages the user's registration and routes the call to the Twilio Gateway via a Peering Interface.

183 Session Progress: Before the call is officially "Answered" (SIP 200 OK), Twilio can send a 183 message to establish early media. This allows the AI's first greeting to be heard immediately upon the user's carrier connecting.

2. Media Server as the Hub (ASR/TTS Integration)
In this architecture, the Twilio Media Server acts as the high-speed switchboard:

Deepgram (ASR): The Media Server streams the raw L16 audio from the customer directly to Deepgram using a persistent gRPC or WebSocket connection. This minimizes the "hop" to your application server, reducing transcription latency.

ElevenLabs (TTS): When Maestro sends a prompt (text) back to Twilio, the Media Server requests synthesis from ElevenLabs. ElevenLabs streams the audio back to the Media Server, which then encapsulates it into RTP packets for the Richmond caller.

3. The Sierra Stack (Business Application Server)
This is where the complex conversational logic lives, offloading the media heavy-lifting to Twilio.

Conversation Orchestrator (Maestro): The state machine. It manages the handoffs between the user, the LLM, and internal Sierra services. It handles the specific ConversationRelay protocol (Setup, Prompt, Interrupt messages).

Conversation Memory (Memora): Unlike simple cache, Memora provides "long-term" memory. It stores user preferences and previous call summaries, allowing the LLM to say, "I see you called about this yesterday," without the caller repeating themselves.

Conversation Intelligence (CINTEL): A non-blocking service that watches every turn. It calculates a "Health Score" for the call. If CINTEL sees that the LLM is hallucinating or the user's sentiment is turning negative, it signals an immediate override.

Agent Connect (TAC): If the AI reaches a "Tool Call" that requires a human (e.g., escalate_to_manager), TAC manages the warm transfer. It provides the human agent with a real-time transcript from Memora and CINTEL insights before the audio is even bridged.

4. Latency Considerations for Solution Architects
Mouth-to-Ear (M2E) Latency: By utilizing Deepgram's Nova-3 (sub-300ms) and ElevenLabs Flash v2.5 (sub-100ms), the total turnaround time from user speech to AI response is typically under 700ms, which is the threshold for a natural "human" feeling conversation.

Regional Colocation: It is imperative that your Business Application Server and the Deepgram/ElevenLabs endpoints are located in the same regional data center (e.g., AWS ap-southeast-2 for Sydney) to avoid cross-continental WebSocket latency.