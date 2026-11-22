# 🏥 CareUp (Schedula) — Enterprise Healthcare Management & AI-Powered Doctor Booking Platform

> **Production-Grade Full-Stack Healthcare Platform**  
> Built with **Next.js 16 (App Router & Turbopack)**, **React 19**, **NestJS 11**, **TypeORM**, **PostgreSQL (Neon Serverless)**, **Google Gemini 2.0 Flash AI**, **Socket.IO WebSockets**, **Vonage Multi-Channel Notifications (WhatsApp & SMS)**, and **Razorpay**.

---

[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2016%20%28App%20Router%29-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/UI-React%2019-blue?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-blue?logo=typescript)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/Backend-NestJS%2011-red?logo=nestjs)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%20%28Neon%29-336791?logo=postgresql)](https://neon.tech/)
[![Google Gemini](https://img.shields.io/badge/AI-Gemini%202.0%20Flash-4285F4?logo=google)](https://aistudio.google.com/)
[![Socket.IO](https://img.shields.io/badge/Realtime-Socket.IO-010101?logo=socket.io)](https://socket.io/)
[![Tailwind CSS](https://img.shields.io/badge/Styling-Tailwind%20CSS%20v4-38B2AC?logo=tailwindcss)](https://tailwindcss.com/)
[![Razorpay](https://img.shields.io/badge/Payments-Razorpay-02042B?logo=razorpay)](https://razorpay.com/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

---

## 📑 Table of Contents

- [🚀 Lighthouse Performance Report](#-lighthouse-performance-report)
- [🌐 Live Production Deployments](#-live-production-deployments)
- [✨ Key Features by Portal](#-key-features-by-portal)
  - [1. Patient Experience & Booking Flow](#1-patient-experience--booking-flow)
  - [2. Free Continuous AI Voice & Chat Assistant](#2-free-continuous-ai-voice--chat-assistant)
  - [3. Practitioner / Doctor Portal](#3-practitioner--doctor-portal)
  - [4. Clinic Receptionist Desk](#4-clinic-receptionist-desk)
  - [5. Administrative Oversight](#5-administrative-oversight)
- [📡 Real-Time & Notification Infrastructure](#-real-time--notification-infrastructure)
- [💳 Payments, Token Hold & Automated Refunds](#-payments-token-hold--automated-refunds)
- [👥 Demo Accounts & Credentials](#-demo-accounts--credentials)
- [🏗️ Technical Architecture](#️-technical-architecture)
- [🗂️ Database Schema & Entity Relationships](#️-database-schema--entity-relationships)
- [💻 Local Development Setup](#-local-development-setup)
  - [Backend Setup](#1-backend-setup)
  - [Frontend Setup](#2-frontend-setup)
- [🔐 Environment Variables Reference](#-environment-variables-reference)
- [📖 API Reference Summary](#-api-reference-summary)
- [🧪 Testing & Verification](#-testing--verification)
- [📁 Repository Structure](#-repository-structure)
- [📄 License](#-license)

---

## 🚀 Lighthouse Performance Report

The Doctor Booking application has been tested using Google Lighthouse to evaluate performance, accessibility, SEO, and best practices.

| Category | Score |
|---|---:|
| Performance | 99/100 |
| Accessibility | 89/100 |
| Best Practices | 100/100 |
| SEO | 100/100 |

### Core Web Vitals & Performance Metrics

| Metric | Result |
|---|---:|
| First Contentful Paint (FCP) | 0.4s |
| Largest Contentful Paint (LCP) | 0.9s |
| Total Blocking Time (TBT) | 0ms |
| Cumulative Layout Shift (CLS) | 0 |
| Speed Index | 1.1s |

**Highlights:**
- Excellent page loading performance.
- Zero Total Blocking Time.
- Zero Cumulative Layout Shift.
- Optimized rendering and loading experience.

*Tested using Google Lighthouse. Scores may vary depending on the testing environment and device.*

---

## 🌐 Live Production Deployments

| Service | Platform | URL |
|---|---|---|
| **Frontend Web Application** | Vercel | [https://frontend-tau-five-72.vercel.app](https://frontend-tau-five-72.vercel.app) |
| **Backend REST API & WebSockets** | Render | [https://doctorr-booking-1.onrender.com](https://doctorr-booking-1.onrender.com) |
| **Postman API Collection** | Postman | [View & Test APIs Workspace](https://www.postman.com/work-anas79-6594293/workspace/anas-ali-s-workspace/collection/50962245-d9f6454f-bca8-472e-91cd-a1de685fce2c?action=share&source=copy-link&creator=50962245) |
| **Database** | Neon Serverless | PostgreSQL with automated TypeORM migrations |

---

## ✨ Key Features by Portal

### 1. Patient Experience & Booking Flow
- **Specialist Discovery:** Search physicians by name, department, or specialization with real-time availability badges and experience metrics.
- **Smart Slot Booking:** View real-time divided slots with conflict-avoidance and dual scheduling modes (**STREAM** and **WAVE**).
- **Live Queue Tracker:** Live tracking of the current serving token (`#queuePosition`), sequential queue numbering, and estimated wait times.
- **QR Code Check-in:** Instant clinic check-in via unique QR code scan (`/checkin/:appointmentId`) upon clinic arrival.
- **Comprehensive Medical Health Profile:** Secure storage of blood group, allergies, chronic conditions, and continuous past doctor consultation notes.
- **Appointment Lifecycle Management:** In-app reschedule and cancellation workflows with automatic slot release and auto-refund initiation.
- **Multi-Channel Notification Center:** Granular preference toggles for receiving alerts across Email, SMS, and WhatsApp.

### 2. Free Continuous AI Voice & Chat Assistant
- **Zero-Paid-Cost Reasoning:** Powered by **Google Gemini 2.0 Flash Free Tier** (15 RPM / 1,500 RPD) via Google AI Studio — zero credit card requirement.
- **Continuous Two-Way Voice Loop:** Client-side speech-to-text (STT) and text-to-speech (TTS) utilizing the browser **Web Speech API** (`SpeechRecognition` & `window.speechSynthesis`) with Hindi (`hi-IN`) and Indian English (`en-IN`) voice support.
- **Echo Prevention & Barge-In:** Intelligent state machine automatically pauses speech capture while the AI speaks and halts audio playback the moment the user interrupts.
- **Two-Step Confirmation Safety:** Destructive actions (Booking, Rescheduling, Canceling) generate a 5-minute TTL preview token; actual modifications execute **only** upon explicit voice confirmation (*"Haan confirm karo"* / *"Yes confirm"*) or button click.
- **Healthcare Privacy & PII Strip:** Anonymization filters redact patient phone numbers, emails, addresses, allergies, and clinical notes before transmitting payloads to the LLM.
- *Detailed Architecture & Specs: See [AI_ASSISTANT_GUIDE.md](file:///d:/Doc-booking/AI_ASSISTANT_GUIDE.md).*

### 3. Practitioner / Doctor Portal
- **My-Day Live Queue Management:** Real-time patient roster with token numbers, appointment status triage, and instant action controls:
  - `CONFIRMED` ➔ **Check-In** (assigns sequential queue token)
  - `CHECKED_IN` ➔ **Start Consultation** (alerts patient to enter consultation room)
  - `IN_CONSULTATION` ➔ **Complete** (marks visit concluded and saves clinical notes)
  - **No-Show** & **Doctor Cancellation** handlers with automated alerts.
- **Patients Directory (`/doctor/patients`):** Searchable clinical roster aggregating returning patients, allergy warnings, chronic conditions, and historical visit notes.
- **Recurring Availability Engine:** Configure working shifts per day of the week, slot durations (15, 20, 30, 45, 60 minutes), buffer times, and scheduling modes.
- **Custom Overrides & Leave Management:** Mark vacation or leave dates with automatic reschedule notifications sent to affected patients.
- **Receptionist Staff Assignment:** Manage clinic receptionists and delegate daily queue dispatching.

### 4. Clinic Receptionist Desk
- **Walk-in & Phone Booking:** Swift appointment creation for on-premise walk-in patients.
- **Live Clinic Queue Dispatcher:** Physical queue verification, token issuance, and check-in confirmation (`/receptionist/queue`).
- **Real-Time Synchronized Rosters:** Simultaneous sync with the doctor's active My-Day queue via Socket.IO.

### 5. Administrative Oversight
- **Doctor Verification System:** Clinical credential validation, document audits, and registration approvals (`/admin/doctors`).
- **System-Wide Analytics:** Real-time platform metrics, active booking statistics, and operational monitoring.
- **Practitioner Leave Approval:** Central oversight of doctor leave requests and schedule exceptions.

---

## 📡 Real-Time & Notification Infrastructure

```
                               ┌────────────────────────────────┐
                               │   Event Trigger (NestJS Core)  │
                               └───────────────┬────────────────┘
                                               │
             ┌───────────────────┬─────────────┴───────┬───────────────────┐
             ▼                   ▼                     ▼                   ▼
    ┌─────────────────┐ ┌─────────────────┐  ┌───────────────────┐ ┌───────────────┐
    │    Socket.IO    │ │ Vonage Messages │  │    Vonage SMS     │ │   Nodemailer  │
    │ WebSockets (/   │ │  (WhatsApp API  │  │  (REST API with   │ │ (HTML Clinical│
    │  appointments)  │ │    Sandbox)     │  │  'CareUp' Sender) │ │   Templates)  │
    └─────────────────┘ └─────────────────┘  └───────────────────┘ └───────────────┘
```

- **Socket.IO Real-Time Gateway:** Broadcasts queue shifts, doctor status changes, and token increments to connected patient and doctor dashboards without page refreshes.
- **Vonage WhatsApp Messages API:** Official sandbox integration with Application JWT authentication (`private.key` file mount) and delivery webhooks (`/webhooks/status`).
- **Vonage SMS API:** Global alphanumeric sender ID (`CareUp`) with sandbox test-number mapping.
- **Nodemailer / Brevo Email:** Transactional confirmation, reschedule receipts, and cancellation advisories.

---

## 💳 Payments, Token Hold & Automated Refunds

- **15-Minute Slot Lock:** Slot transitions to `PENDING_PAYMENT` upon selection, preventing concurrent double-booking while the patient completes checkout.
- **Razorpay Integration:** Server-side HMAC SHA256 signature verification for payment security.
- **Automated Refunds:** Triggered automatically when an appointment is cancelled by the doctor or clinic administration.

---

## 👥 Demo Accounts & Credentials

All seeded demo accounts share the uniform password: **`Password123!`**

### Administrative Portal
| Role | Email | Password | Access Path |
|---|---|---|---|
| **Super Admin** | `admin@careup.app` | `AdminPassword123!` | `/admin/login` |

### Specialist Doctors
| Doctor Name | Specialization | Email | Experience |
|---|---|---|---|
| **Dr. Rajesh Sharma** | Cardiologist | `rajesh.sharma@schedula.com` | 14 Years |
| **Dr. Priya Patel** | Dermatologist | `priya.patel@schedula.com` | 9 Years |
| **Dr. Amit Verma** | Neurologist | `amit.verma@schedula.com` | 16 Years |
| **Dr. Ananya Iyer** | Pediatrician | `ananya.iyer@schedula.com` | 8 Years |
| **Dr. Vikram Rao** | Orthopedist | `vikram.rao@schedula.com` | 12 Years |
| **Dr. Sneha Gupta** | General Physician | `sneha.gupta@schedula.com` | 11 Years |
| **Dr. Meera Reddy** | Gynecologist | `meera.reddy@schedula.com` | 15 Years |
| **Dr. Farhan Khan** | ENT Specialist | `farhan.khan@schedula.com` | 7 Years |

### Patients
| Patient Name | Email | Demographics |
|---|---|---|
| **Rahul Verma** | `patient1@schedula.com` | 29 yrs, Male, Bangalore |
| **Pooja Sharma** | `patient2@schedula.com` | 34 yrs, Female, Kolkata |

### AI Synthetic Demo Accounts (Seeded via `npm run seed:ai`)
*All AI accounts use password: `TestPassword123!`*
- **Doctor:** `ai.doctor@example.com` (Dr. Aryan Sharma, Cardiologist)
- **Patient 1:** `ai.patient1@example.com` (Rahul Verma)
- **Patient 2:** `ai.patient2@example.com` (Priya Singh)

---

## 🏗️ Technical Architecture

```
                                  ┌──────────────────────────┐
                                  │   Next.js 16 Frontend    │
                                  │   (Vercel App Router)    │
                                  └────────────┬─────────────┘
                                               │
                        ┌──────────────────────┴──────────────────────┐
                        │ REST API (Bearer Auth) / WebSocket (/appts) │
                        ▼                                             ▼
         ┌──────────────────────────────┐              ┌──────────────────────────────┐
         │     NestJS 11 Backend        │              │     Socket.IO Gateway        │
         │     (Render Web Service)     │              │     (Live Queue & Events)    │
         └──────────────┬───────────────┘              └──────────────────────────────┘
                        │
         ┌──────────────┼───────────────┬──────────────┬──────────────┬──────────────┐
         ▼              ▼               ▼              ▼              ▼              ▼
  ┌─────────────┐ ┌─────────────┐ ┌────────────┐ ┌────────────┐ ┌───────────┐ ┌──────────────┐
  │ Neon DB     │ │ Gemini 2.0  │ │ Vonage     │ │ Vonage     │ │ Razorpay  │ │ Nodemailer / │
  │ (Postgres)  │ │ Flash (AI)  │ │ WhatsApp   │ │ SMS API    │ │ Gateway   │ │ Brevo Email  │
  └─────────────┘ └─────────────┘ └────────────┘ └────────────┘ └───────────┘ └──────────────┘
```

---

## 🗂️ Database Schema & Entity Relationships

The relational model is managed through **TypeORM** on **PostgreSQL**.

For complete entity attributes and diagram files, see [ER_DIAGRAM.md](file:///d:/Doc-booking/ER_DIAGRAM.md).

```
 +------------------+           1 : 0..1          +------------------+
 |       User       | --------------------------> |     Patient      |
 +------------------+                             +------------------+
          |                                                |
          | 1 : 0..1                                       | 1 : N
          v                                                v
 +------------------+           1 : N             +------------------+
 |      Doctor      | --------------------------> |   Appointment    |
 +------------------+                             +------------------+
          |                                                ^
          | 1 : N                                          |
          v                                                | 1 : N
 +------------------+                                      |
 |   Availability   | -------------------------------------+
 +------------------+
```

| Relationship | Cardinality | Business Logic |
|---|---|---|
| `User` ➔ `Patient` | `1 : 0..1` | A registered user may link to one medical patient profile. |
| `User` ➔ `Doctor` | `1 : 0..1` | A registered user may be onboarded as a certified medical practitioner. |
| `Doctor` ➔ `Availability` | `1 : N` | A physician manages multiple recurring weekly or custom date-override shifts. |
| `Patient` ➔ `Appointment` | `1 : N` | A patient books consultations across different specialties. |
| `Doctor` ➔ `Appointment` | `1 : N` | A practitioner receives, conducts, and files clinical notes for appointments. |
| `Availability` ➔ `Appointment` | `1 : N` | Appointments are booked against a specific doctor's availability block. |

---

## 💻 Local Development Setup

### Prerequisites
- **Node.js** >= 18.x
- **PostgreSQL** (Local instance or Neon Serverless connection string)
- **npm** or **pnpm**

---

### 1. Backend Setup

```bash
# 1. Navigate to backend directory
cd backend

# 2. Install dependencies
npm install

# 3. Create environment configuration
cp .env.example .env
# Fill in your DATABASE_URL, GEMINI_API_KEY, and secrets

# 4. Execute database migrations
npm run migration:run

# 5. Seed default practitioners and patients
npm run seed

# 6. (Optional) Seed Admin and AI testing fixtures
npm run seed:admin
npm run seed:ai

# 7. Start the backend in development watch mode (http://localhost:3001)
npm run start:dev
```

---

### 2. Frontend Setup

```bash
# 1. Navigate to frontend directory
cd frontend

# 2. Install dependencies
npm install

# 3. Create local environment configuration
cp .env.example .env.local
# Verify NEXT_PUBLIC_API_URL=http://localhost:3001

# 4. Check production build compatibility
npm run build

# 5. Launch Next.js development server with Turbopack (http://localhost:3000)
npm run dev
```

---

## 🔐 Environment Variables Reference

### Backend (`backend/.env`)

```env
# Server
PORT=3001
NODE_ENV=development
CLIENT_URL=http://localhost:3000
APP_BASE_URL=https://doctorr-booking-1.onrender.com

# Authentication
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d

# Database (PostgreSQL / Neon)
DATABASE_URL=postgresql://user:password@host:5432/schedula?sslmode=require

# Razorpay Payments
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=your_razorpay_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret

# Multi-Channel Communications (Vonage)
VONAGE_API_KEY=your_key
VONAGE_API_SECRET=your_secret
VONAGE_SMS_FROM=CareUp
VONAGE_APPLICATION_ID=your_vonage_app_uuid
VONAGE_PRIVATE_KEY_PATH=/etc/secrets/private.key
VONAGE_WHATSAPP_FROM=14157386170
VONAGE_USE_SANDBOX=true

# Google Gemini Free-Tier AI
GEMINI_API_KEY=AIzaSy...your_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash
AI_PROVIDER=gemini
AI_ENABLE_VOICE_INPUT=true
AI_ENABLE_VOICE_OUTPUT=true
AI_ENABLE_CONTINUOUS_VOICE=true
AI_SEND_PATIENT_NAMES=false
AI_DAILY_MESSAGE_CAP_PER_USER=30
```

### Frontend (`frontend/.env.local`)

```env
# Backend REST & Socket Endpoints
API_URL=http://localhost:3001
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001

# Razorpay Public Key
NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_...
```

---

## 📖 API Reference Summary

All API endpoints are prefixed with `/api`. Authenticated endpoints require an HTTP-Only Bearer JWT cookie or header.

### 🔑 Authentication (`/api/auth`)
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Register new doctor or patient user | Public |
| `POST` | `/api/auth/login` | Authenticate user & set JWT session | Public |
| `POST` | `/api/auth/logout` | Terminate session & clear cookies | Public |
| `GET` | `/api/auth/me` | Fetch currently authenticated user | Authenticated |

### 👨‍⚕️ Doctors (`/api/doctor`)
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/api/doctor` | Search and filter doctors by specialty | Public |
| `GET` | `/api/doctor/:id` | Retrieve practitioner profile and reviews | Public |
| `GET` | `/api/doctor/:id/slots` | Fetch bookable slots for a given date | Public |
| `POST` | `/api/doctor/availability` | Create weekly recurring shift | Doctor |
| `GET` | `/api/doctor/availability` | 30-day schedule dashboard with divided slots | Doctor |
| `POST` | `/api/doctor/availability/override` | Add date-specific custom schedule | Doctor |
| `POST` | `/api/doctor/availability/unavailable` | Set unavailability & auto-reschedule affected patients | Doctor |
| `GET` | `/api/doctor/appointments` | Doctor's scheduled consultations | Doctor |
| `GET` | `/api/doctor/patients` | Comprehensive patient directory & visit stats | Doctor |
| `GET` | `/api/doctor/patients/:patientId` | Complete patient timeline & clinical records | Doctor |
| `PATCH` | `/api/doctor/appointments/:id/clinical-notes` | Save clinical diagnosis and notes | Doctor |

### 🩺 Patients & Appointments (`/api/patient` & `/api/appointment`)
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/api/patient/profile` | Set up patient demographics & medical record | Patient |
| `GET` | `/api/patient/dashboard` | Patient dashboard metrics & upcoming visits | Patient |
| `POST` | `/api/appointment` | Book an available slot (with 15-min token lock) | Patient |
| `GET` | `/api/appointment/my` | List patient's past and upcoming appointments | Patient |
| `PATCH` | `/api/appointment/:id/reschedule` | Reschedule appointment to another slot | Patient |
| `PATCH` | `/api/appointment/:id/cancel` | Cancel consultation & initiate auto-refund | Patient |

### 🤖 AI Assistant (`/api/ai`)
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/api/ai/chat` | Send conversational voice/text message to Gemini | Patient / Doctor |
| `POST` | `/api/ai/confirm` | Confirm a 2-step booking/reschedule preview token | Patient / Doctor |

### 🔔 Webhooks (`/webhooks`)
| Method | Endpoint | Description | Access |
|---|---|---|---|
| `POST` | `/webhooks/inbound` | Inbound WhatsApp & SMS message receiver | Vonage Webhook |
| `POST` | `/webhooks/status` | Delivery status receipts (delivered/read/failed) | Vonage Webhook |

---

## 🧪 Testing & Verification

The backend includes a comprehensive Jest unit and integration test suite covering appointment booking, queue calculations, and AI assistant security.

```bash
cd backend

# Run the full unit test suite
npm test

# Run the AI Assistant verification suite (15 security & confirmation tests)
npx jest src/ai/tests/ai.spec.ts

# Generate test coverage report
npm run test:cov
```

**AI Test Suite Highlights:**
- ✅ Zero-cost daily message quota enforcement.
- ✅ Two-step destructive action confirmation validation.
- ✅ PII redaction & clinical privacy masking.
- ✅ Slot double-booking prevention.

---

## 📁 Repository Structure

```
Doc-booking/
├── backend/                           # NestJS 11 REST API & WebSocket Gateway
│   ├── src/
│   │   ├── admin/                     # System analytics and doctor approval
│   │   ├── ai/                        # Google Gemini AI assistant & continuous voice loop
│   │   ├── appointment/               # Booking logic, queue calculations, stream/wave modes
│   │   ├── auth/                      # JWT auth, Passport strategy, bcrypt security
│   │   ├── check-in/                  # QR Code check-in verification engine
│   │   ├── doctor/                    # Profiles, availability engine, patient directory
│   │   ├── notification/              # Multi-channel alerts (Vonage WhatsApp, SMS, Email)
│   │   ├── patient/                   # Medical profiles, allergies, chronic conditions
│   │   ├── payment/                   # Razorpay orders, signatures, auto-refunds
│   │   ├── receptionist/              # Reception desk queue management
│   │   ├── sockets/                   # Realtime appointment gateway (/appointments)
│   │   ├── migrations/                # TypeORM schema migrations
│   │   ├── seed.ts                    # Reference doctors & patients seeder
│   │   └── seed-ai.ts                 # Synthetic testing fixture seeder
│   └── package.json
│
├── frontend/                          # Next.js 16 App Router Web Application
│   ├── src/
│   │   ├── app/                       # App Router routes and Next.js server proxies
│   │   │   ├── (auth)/                # Login, signup, forgot-password, verify-email
│   │   │   ├── admin/                 # Administrator dashboards, leaves, doctor approvals
│   │   │   ├── checkin/               # Patient QR check-in landing page
│   │   │   ├── doctor/                # My-Day live queue, availability, patients directory
│   │   │   ├── doctors/               # Public specialist directory & slot selector
│   │   │   ├── patient/               # Patient dashboard, bookings, medical records
│   │   │   ├── receptionist/          # Reception desk queue and walk-in dispatch
│   │   │   └── api/                   # Server-side API proxies & cookie handlers
│   │   ├── components/                # Modular React UI components & dialogs
│   │   │   ├── ai/                    # Voice assistant drawer, floating trigger, orb avatar
│   │   │   ├── auth/                  # Auth cards and sliding panels
│   │   │   ├── doctor/                # MyDayClient, DoctorPatientsClient, PatientProfileModal
│   │   │   └── patient/               # PatientProfileForm, LiveQueueButton
│   │   ├── hooks/                     # Custom React hooks (voice recognition, sockets)
│   │   ├── lib/                       # Axios interceptors, schemas, date utils
│   │   └── types/                     # Shared TypeScript definitions
│   └── package.json
│
├── AI_ASSISTANT_GUIDE.md              # Deep technical guide for Free Gemini Voice Assistant
├── ER_DIAGRAM.md                      # Relational entity architecture & mappings
├── er_diagram.png                     # Visual ER Diagram
└── README.md                          # Root Project Documentation
```

---

## 📄 License

This project is licensed under the **MIT License**.  
Developed with ❤️ for **CareUp (Schedula) Healthcare Systems**.
