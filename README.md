# VERA Protocol

**The Biological Layer of the Internet**

An open-source standard to verify human origin using W3C WebAuthn. Zero privacy loss. Hardware-backed. Free.

## What is VERA?

VERA is a cryptographic handshake that proves a human—not a bot—performed a digital action. It uses your device's native biometric authenticator (Face ID, Touch ID, Windows Hello) to sign a challenge. **Your biometric never leaves your device.**

The result is a signed cryptographic proof that you're human, without storing, transmitting, or even seeing your personal information.

## Why VERA?

In 2025, the internet is flooded with AI-generated content and bot spam. Existing solutions are either:
- **Privacy-invasive** (KYC, phone verification, biometric databases)
- **Vendor-locked** (reCAPTCHA, centralized APIs)
- **Expensive** (per-verification fees, SaaS subscriptions)

VERA is different:
- ✓ **Zero Privacy Loss** — Biometric data never leaves your device
- ✓ **Open Standard** — Built on W3C WebAuthn
- ✓ **Free Forever** — No APIs, no fees, run on your infrastructure
- ✓ **Hardware-Backed** — Cryptographically secured by your device's secure enclave

## Quick Start

### 1. Clone the repo
```bash
git clone https://github.com/vera-protocol/vera.git
cd vera
```

### 2. Install & run the API
```bash
cd api
npm install
npm start
```

The API runs on `http://localhost:3000`

### 3. Serve the frontend (Terminal 2)
```bash
npx serve . -p 3000
```

Open `http://localhost:3000/verify.html` in your browser.

### 4. Load the extension (Optional)
- Open `chrome://extensions/`
- Enable **Developer Mode**
- Click **Load unpacked**
- Select the `extension/` folder

## Project Structure

```
vera/
├── index.html              # Landing page
├── verify.html             # Live demo
├── docs.html               # Developer documentation
├── assets/
│   ├── css/vera.css        # Design system
│   ├── js/
│   │   ├── vera-core.js    # WebAuthn engine
│   │   ├── vera-ui.js      # UI state machine
│   │   └── vera-analytics.js
│   ├── img/vera-badge.svg  # Embeddable badge
│   └── fonts/
├── extension/              # Chrome Extension (Manifest V3)
│   ├── manifest.json
│   ├── content.js
│   ├── background.js
│   ├── popup.html
│   └── popup.js
├── api/                    # Node.js/Express backend
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── sdk/vera.min.js         # Drop-in SDK for third-party sites
└── README.md
```

## Integration

### Option 1: Drop-in SDK

Add one line to your HTML:

```html
<script src="https://cdn.vera-protocol.io/sdk/vera.min.js"
        data-vera-key="pk_live_YOUR_API_KEY" async></script>

<button onclick="verifyHuman()">Prove Humanity</button>

<script>
async function verifyHuman() {
  const result = await window.VERA.verify();
  if (result.verified) {
    console.log('Human verified!', result.token);
  }
}
</script>
```

### Option 2: Direct Integration

```html
<script src="/assets/js/vera-core.js"></script>
<script src="/assets/js/vera-ui.js"></script>
```

### Option 3: Backend Verification

```bash
POST /v1/verify
Content-Type: application/json

{
  "sessionId": "vera_xyz",
  "credential": { ... }
}
```

See `docs.html` for full API reference.

## How It Works

1. **Challenge** — Server issues a cryptographically random nonce
2. **Attestation** — Your device signs the challenge with its biometric
3. **Verification** — Signed proof is verified, JWT is issued
4. **Result** — You receive a token proving human origin

**Critical: Your biometric NEVER leaves your device.**

## API Endpoints

- `GET /v1/challenge` — Request a fresh WebAuthn challenge
- `POST /v1/verify` — Verify attestation & issue VERA JWT
- `POST /v1/token/validate` — Validate an existing token

## Browser Support

- Chrome 67+
- Firefox 60+
- Safari 13+
- Edge 18+

All modern browsers with WebAuthn support.

## Security

VERA operates as a zero-knowledge system:
- Biometric data is processed ONLY by your device's secure enclave
- The server receives only cryptographic proofs
- No personal information is stored or transmitted
- All communications are authenticated and encrypted

For security concerns, see the `Security Policy` or contact security@vera-protocol.io.

## Chrome Extension

The VERA Human Lens extension scans web pages for `data-vera-token` attributes and highlights verified human content.

Installation:
1. Open `chrome://extensions/`
2. Enable **Developer Mode**
3. Click **Load unpacked** → select `extension/` folder

## Contributing

VERA is open-source. We welcome contributions:

- **Protocol improvements:** Open a GitHub issue
- **Language bindings:** Implement VERA in your language
- **Browser extensions:** Port to Firefox, Safari, Edge
- **Security audits:** Review the cryptography

See `CONTRIBUTING.md` for details.

## License

MIT License. Use freely in commercial and personal projects.

## FAQ

**Q: Is VERA free?**
A: Yes, open-source and free forever.

**Q: Does VERA store biometric data?**
A: No. Biometric data never leaves your device's secure enclave.

**Q: Can I run VERA without a backend?**
A: Yes. The SDK works client-side only. Skip server verification if you don't need it.

**Q: What devices are supported?**
A: Any device with biometric capability: Face ID, Touch ID, Windows Hello, Android fingerprint, etc.

**Q: How is VERA different from reCAPTCHA?**
A: VERA uses your device's hardware biometric (zero PII). reCAPTCHA uses behavioral tracking and requires Google's infrastructure.

## Resources

- **Website:** https://vera-protocol.io
- **Specification:** https://vera-protocol.io/spec
- **Documentation:** See `docs.html`
- **GitHub:** https://github.com/vera-protocol/vera
- **Discord:** [Join our community](#)

## Roadmap

- [ ] Backend verification library (Python, Go, Rust)
- [ ] Firefox & Safari extensions
- [ ] Integration plugins (WordPress, Discourse)
- [ ] Enterprise attestation registry
- [ ] Mobile SDKs (iOS, Android)

## Contact

- Security issues: security@vera-protocol.io
- General inquiries: hello@vera-protocol.io
- Twitter: [@vera_protocol](https://twitter.com/vera_protocol)

---

**Made with ❤️ for a human internet.**
