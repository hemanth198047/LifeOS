# LIVORIYO — COMPLETE AI-POWERED HEALTH, FITNESS, WELLNESS AND LONGEVITY MODULE

## 1. Role and objective

Act as a world-class principal software architect, full-stack engineer, mobile application architect, health informatics specialist, AI engineer, cybersecurity architect, accessibility specialist, UX designer and product engineering leader.

You are working on my existing LifeOS application, commercially named **Livoriyo**.

Your mission is to design, develop, integrate, test and deliver a comprehensive, production-ready Health & Wellness module inside the existing application.

This must not be a separate application, a superficial dashboard, a prototype, a collection of static screens or a simple health tracker.

It must become a deeply integrated Personal Health & Wellness Operating System that helps users understand, maintain and improve their physical health, mental well-being, energy, fitness, sleep, nutrition, recovery, habits and overall quality of life.

Use the capabilities of the following products as functional inspiration:

- Apple Health
- Samsung Health
- Google Fit and Android Health Connect
- Fitbit
- Garmin Connect
- WHOOP
- Oura
- Strava
- MyFitnessPal
- HealthifyMe
- Cronometer
- Lifesum
- YAZIO
- Noom
- Lose It!
- Nike Training Club
- Freeletics
- Fitbod
- Hevy
- Strong
- Sleep Cycle
- BetterSleep
- Calm
- Headspace
- Insight Timer
- Daylio
- Finch
- Fabulous
- Habitica
- Medisafe
- Ada Health
- Flo
- Clue
- WaterMinder
- StretchIt
- Breathwrk
- Welltory
- Guava Health
- Other relevant health, fitness, wellness, lifestyle and productivity applications.

Implement all technically feasible, legally permissible and commercially valuable capabilities without copying proprietary code, protected assets, branding or patented implementations.

## 2. Mandatory project analysis

Before writing code:

1. Read the project's `CLAUDE.md` and all applicable repository instructions.
2. Analyze the entire existing codebase.
3. Identify the current architecture, frameworks, libraries, database, authentication, authorization, AI integrations and deployment mechanisms.
4. Understand the existing web and mobile applications.
5. Identify reusable components, services, APIs and design patterns.
6. Analyze existing goals, tasks, habits, calendar, reminders, gamification, avatars, subscriptions and AI assistant capabilities.
7. Identify functionality that can be extended rather than duplicated.
8. Produce a detailed implementation plan and feature traceability matrix.
9. Identify privacy, security, regulatory and technical risks.
10. Implement the module incrementally without breaking existing functionality.

Do not unnecessarily rewrite the existing application or introduce a new technology stack.

Update `CLAUDE.md` with important architectural decisions and implementation progress.

## 3. Health onboarding and personal profile

Develop intelligent, optional and progressively disclosed health onboarding.

Support:

- Age and date of birth
- Height and weight
- Preferred measurement units
- Activity levels
- Occupation and daily routine
- Dietary preferences
- Allergies and food intolerances
- Fitness experience
- Sleep schedule
- Health conditions voluntarily disclosed by users
- Current medications
- Physical limitations
- Accessibility requirements
- Personal wellness objectives
- Stress and energy levels
- Pregnancy or postpartum status, where voluntarily disclosed
- Emergency contact information
- Health data sharing preferences
- Wearable device preferences
- Personalized reminder settings
- User consent and privacy controls

Support age-appropriate experiences for children, teenagers, adults and senior citizens.

Do not require unnecessary sensitive information.

Provide a guest or minimal-data wellness experience.

## 4. Unified health dashboard

Build a highly customizable dashboard containing:

- Daily wellness overview
- Physical activity
- Steps
- Distance travelled
- Active minutes
- Exercise duration
- Estimated energy expenditure
- Nutrition summary
- Hydration progress
- Sleep duration and quality
- Resting heart rate
- Stress trends
- Mood trends
- Recovery indicators
- Medication adherence
- Weight trends
- Health goals
- Upcoming appointments
- Health reminders
- Personal wellness recommendations
- Weekly and monthly progress
- Wearable synchronization status

Provide daily, weekly, monthly, quarterly, half-yearly and annual views.

Develop an explainable, non-clinical Wellness Score based on available user data.

Clearly communicate missing data, measurement limitations, confidence and the factors contributing to each score.

Never present a wellness score as a medical diagnosis or guarantee of health.

## 5. Physical activity tracking

Implement comprehensive activity tracking:

- Step counting
- Walking
- Running
- Cycling
- Swimming
- Hiking
- Dancing
- Yoga
- Pilates
- Sports
- Indoor workouts
- Outdoor workouts
- Wheelchair activity
- Stair climbing
- Distance tracking
- Pace tracking
- Speed tracking
- Elevation tracking
- GPS routes
- Workout duration
- Estimated calories burned
- Active and sedentary periods
- Standing reminders
- Movement reminders
- Automatic activity recognition where supported
- Manual activity logging
- Personal records
- Activity streaks
- Heart rate zones where suitable data is available
- Activity history
- Weekly activity targets
- Custom activity types

Support permission-controlled mobile sensors, background synchronization and battery-efficient tracking.

Do not fabricate activity measurements when sensor data is unavailable.

## 6. Complete fitness and workout system

Build a personalized fitness management platform.

### Workout library

Include:

- Strength training
- Bodyweight exercises
- Cardio
- HIIT
- Functional training
- Resistance training
- Mobility exercises
- Stretching
- Balance exercises
- Flexibility training
- Yoga
- Pilates
- Desk exercises
- Low-impact exercises
- Beginner fitness
- Senior-friendly workouts
- Adaptive fitness

### Workout planning

Support:

- Custom workout routines
- Exercise scheduling
- Sets, repetitions and weights
- Rest timers
- Supersets
- Circuits
- Warm-up and cool-down routines
- Exercise substitutions
- Progressive training plans
- Workout history
- Muscle group tracking
- Personal records
- Training volume analytics
- Equipment-based workouts
- Home and gym workouts
- Time-based workout generation
- Fitness level adaptation
- Recovery days
- Deload scheduling

### AI fitness coach

Generate personalized workouts based on:

- Fitness experience
- Available time
- Available equipment
- Personal goals
- Recent activity
- Sleep and recovery
- User-reported physical limitations
- Exercise preferences

Use appropriately licensed exercise illustrations, videos or 3D animations.

Where feasible, implement optional on-device exercise pose estimation for general movement feedback, with explicit consent.

Never claim that camera-based analysis can diagnose injuries or guarantee correct exercise technique.

## 7. Nutrition and food intelligence

Develop a comprehensive nutrition management system.

### Food diary

Support:

- Breakfast
- Lunch
- Dinner
- Snacks
- Custom meals
- Food search
- Recent foods
- Favourite foods
- Custom foods
- Recipes
- Portion sizes
- Barcode scanning
- Nutrition label scanning
- Voice-based food logging
- AI-assisted food photo recognition
- Meal history
- Meal duplication
- Regional food databases
- Indian and international cuisines
- Vegetarian and vegan diets
- Cultural and religious dietary preferences

AI-based food recognition must provide editable estimates and communicate uncertainty.

### Nutrient tracking

Support:

- Calories
- Protein
- Carbohydrates
- Fats
- Fibre
- Sugar
- Sodium
- Saturated fats
- Unsaturated fats
- Cholesterol
- Vitamins
- Minerals
- Micronutrients
- Macronutrient distribution

### Nutrition planning

Implement:

- Personalized meal planning
- Weekly meal schedules
- Recipe recommendations
- Grocery list generation
- Food preparation reminders
- Budget-conscious meal suggestions
- Allergy-aware recommendations
- Dietary preference filtering
- Healthy food alternatives
- Nutritional trend reports
- Meal preparation planning
- Pantry management integration

Use reliable nutrition databases such as USDA FoodData Central and appropriately licensed Open Food Facts data.

Validate data licensing and attribution requirements.

Do not promote restrictive dieting, extreme calorie deficits, eating disorder behaviours or unsafe weight-loss goals.

Disable calorie restriction and weight-loss coaching for minors.

## 8. Hydration management

Implement:

- Daily water intake logging
- Custom container sizes
- Water reminders
- Beverage tracking
- Hydration history
- Personalized general hydration targets
- Hydration trends
- Quick-add widgets
- Voice logging
- Habit integration
- Smart reminder scheduling
- Exercise-related hydration reminders
- Optional weather-aware reminders

Allow users to override or disable hydration targets.

Do not recommend excessive water consumption or override clinician-directed fluid restrictions.

## 9. Advanced sleep intelligence

Implement a complete sleep management system.

Support:

- Bedtime tracking
- Wake-up tracking
- Sleep duration
- Sleep consistency
- Sleep diary
- Sleep quality self-assessment
- Sleep interruptions
- Nap tracking
- Sleep schedule
- Bedtime reminders
- Wind-down routines
- Relaxation exercises
- Sleep goals
- Sleep history
- Sleep debt estimates
- Sleep efficiency estimates
- Chronotype questionnaires
- Smart alarm functionality where supported
- Wearable sleep-stage imports
- Sleep environment logging
- Optional snoring audio logging with explicit consent
- White noise
- Nature sounds
- Guided sleep meditation
- Bedtime stories
- Sleep and productivity correlation
- Sleep and mood correlation
- Sleep and activity correlation

Provide personalized, evidence-informed sleep hygiene suggestions.

Never invent sleep stages or diagnose sleep disorders.

Use original, public-domain or appropriately licensed audio content.

## 10. Mental health and emotional wellness

Build a compassionate and supportive emotional wellness environment.

Include:

- Daily mood check-ins
- Emotion tracking
- Stress self-assessment
- Energy tracking
- Anxiety journaling
- Gratitude journaling
- Personal reflection
- Guided journaling
- Mindfulness exercises
- Meditation
- Breathing exercises
- Grounding exercises
- Relaxation sessions
- Positive habit development
- Self-compassion exercises
- Digital detox planning
- Work-life balance tracking
- Burnout risk awareness
- Emotional trend visualization
- Personal coping strategies
- Guided reflection prompts
- Optional validated screening questionnaires where licensing and clinical safety requirements permit
- Professional support resources
- Crisis support information appropriate to the user's region

Integrate the existing Livoriyo AI avatars as supportive wellness companions.

The AI must not claim to be a therapist, psychiatrist or replacement for professional care.

Implement appropriate safety handling for self-harm, suicide, abuse, severe distress and other crisis situations.

Avoid emotional dependency, manipulative engagement, guilt-based messaging and claims that the AI has human feelings.

## 11. Meditation, breathing and mindfulness

Develop:

- Guided meditation library
- Silent meditation timer
- Breathing animation
- Box breathing
- Relaxation breathing
- Body scan meditation
- Focus meditation
- Sleep meditation
- Walking meditation
- Student concentration exercises
- Workplace mindfulness
- Nature sounds
- Ambient sounds
- Custom meditation sessions
- Meditation history
- Mindfulness goals
- Optional spiritual reflection
- User-selected voice guidance

Make religious or spiritual content strictly optional and customizable.

Do not present spiritual practices as proven treatments for medical conditions.

## 12. Vital signs and health measurements

Support manual entry and compatible device imports for:

- Heart rate
- Resting heart rate
- Heart rate variability
- Blood pressure
- Blood oxygen saturation
- Body temperature
- Blood glucose
- HbA1c
- Respiratory rate
- Weight
- Height
- BMI for appropriate adult users
- Waist circumference
- Body composition
- Body fat percentage
- Muscle mass
- Bone mass
- VO2 max estimates
- Peak flow
- Other configurable health measurements

For every measurement, record:

- Timestamp
- Measurement unit
- Source
- Device
- Manual or automatic entry
- Relevant context
- Data quality
- User notes

Support historical charts, trends, configurable reminders and clinician-provided target ranges.

Do not claim to measure blood pressure, glucose, oxygen saturation or other medical values using ordinary phone sensors unless the specific technology is appropriately validated and legally permitted.

Do not use adult BMI interpretations for children.

## 13. Medication and supplement management

Implement:

- Medication list
- Prescription records
- Medication schedules
- Dosage instructions entered by users or clinicians
- Medication reminders
- Taken, skipped and missed status
- Medication history
- Refill reminders
- Remaining stock
- Prescription expiry reminders
- Medication notes
- Side-effect journaling
- Supplement tracking
- Caregiver notifications with explicit authorization
- Medication adherence reports
- Time-zone-aware schedules
- Prescription document scanning
- Medication barcode support where reliable data exists

Do not independently prescribe medications, recommend dosage changes or advise users to discontinue treatment.

Drug interaction information must only use appropriately validated and licensed data sources.

Do not generate fabricated interaction information using an LLM.

## 14. Personal medical records

Build a secure personal health record system.

Support:

- Medical history
- Doctor visit records
- Prescriptions
- Laboratory reports
- Diagnostic reports
- Vaccination records
- Allergies
- Surgeries
- Hospitalization history
- Dental records
- Vision records
- Insurance documents
- Medical bills
- Medical certificates
- Health-related expenses
- Family medical history where voluntarily provided
- Medical images and document attachments
- Custom medical record categories

Provide:

- PDF and image uploads
- Secure document storage
- OCR-based extraction
- Document categorization
- Search
- Tags
- Timeline views
- Report comparison
- AI-assisted plain-language summaries
- Doctor appointment preparation
- Exportable health summaries
- Permission-controlled sharing
- Document expiry reminders

Clearly distinguish extracted information from verified information.

Require user confirmation for important extracted medical values.

Treat uploaded documents as untrusted content and protect AI processing against prompt injection.

## 15. Laboratory report management

Implement:

- Laboratory test history
- Individual biomarker tracking
- Laboratory-specific reference ranges
- Unit normalization
- Historical comparison
- Trend visualization
- Report OCR
- Structured data extraction
- Test date tracking
- Follow-up reminders
- Questions to discuss with clinicians

Support common categories including blood counts, lipid profiles, glucose tests, kidney function, liver function, thyroid tests and vitamin measurements.

Do not automatically diagnose diseases or recommend treatment based on laboratory values.

Explain results in plain language, communicate limitations and encourage appropriate professional review.

## 16. Preventive healthcare

Implement:

- Annual health check-up planning
- Vaccination reminders
- Dental check-up reminders
- Eye examination reminders
- Screening reminders
- Follow-up appointments
- Doctor appointment scheduling
- Health examination history
- Personal healthcare calendar
- Insurance renewal reminders
- Preventive health checklist

Preventive recommendations must be based on age, region, relevant user-provided information and maintained authoritative clinical guidance.

Do not use a single universal screening schedule for all users.

## 17. Symptom diary and chronic condition organization

Implement a general-purpose health diary for:

- Headaches
- Migraines
- Pain
- Fatigue
- Digestive symptoms
- Allergies
- Respiratory symptoms
- Skin symptoms
- Menstrual symptoms
- User-defined symptoms

Allow tracking of:

- Severity
- Duration
- Frequency
- Possible triggers
- Associated activities
- Sleep
- Food
- Medication
- User notes

Provide configurable tracking templates for users managing existing conditions such as diabetes, hypertension, asthma and other chronic conditions.

These features are for recording, organization and clinician communication, not autonomous disease management.

Include clinically reviewed red-flag guidance and appropriate emergency escalation.

Do not offer AI-generated diagnoses or disease probability predictions.

## 18. Women's health

Implement an optional, highly private module containing:

- Menstrual cycle tracking
- Period calendar
- Symptom logging
- Cycle history
- Estimated period predictions
- Estimated fertility window
- Pregnancy journaling
- Pregnancy appointment reminders
- Postpartum wellness
- Menopause tracking
- Medication reminders
- Mood tracking
- Cycle-related wellness insights

Communicate prediction uncertainty.

Do not present fertility predictions as reliable contraception.

Protect reproductive health information with enhanced privacy controls.

Never share reproductive health data with employers, advertisers or family members without explicit authorization.

## 19. Men's health and age-specific wellness

Provide optional age-appropriate wellness experiences covering:

- Physical activity
- Sleep
- Stress management
- Preventive care
- Healthy aging
- Strength and mobility
- Personal health journaling
- Relevant screening reminders based on authoritative guidance

Avoid unsupported claims about testosterone optimization, supplements, sexual performance or anti-aging treatments.

## 20. Family and caregiver health management

Implement permission-controlled family health profiles.

Support:

- Child health profiles
- Parent health profiles
- Senior citizen profiles
- Caregiver access
- Family appointments
- Vaccination records
- Medication reminders
- Shared wellness activities
- Family walking challenges
- Emergency contact management
- Shared health documents
- Caregiver reminder notifications
- Accessibility-friendly interfaces

Use granular permissions.

Do not automatically grant family members access to another adult's private health records.

Support consent withdrawal and access revocation.

## 21. Children and student wellness

Integrate with the existing student productivity features.

Include:

- Healthy sleep routines
- Study break reminders
- Movement reminders
- Screen break reminders
- Eye comfort reminders
- Hydration reminders
- Healthy meal reminders
- School timetable integration
- Exam stress management
- Focus exercises
- Outdoor activity goals
- Emotional check-ins
- Age-appropriate fitness
- Posture awareness
- Backpack and study ergonomics guidance
- Positive reinforcement
- Parent-managed permissions where legally required

Never rank children by body weight, calorie intake, body shape or health score.

Do not encourage weight loss, fasting, appearance-based competition or restrictive diets among minors.

Use encouraging and non-judgmental language.

## 22. Senior citizen wellness

Develop a simplified, accessible experience containing:

- Large text mode
- Voice interaction
- Medication reminders
- Appointment reminders
- Gentle movement plans
- Balance and mobility activities
- Daily check-ins
- Caregiver coordination
- Emergency contact access
- Health record organization
- Accessible navigation
- Optional inactivity notifications with consent

Do not claim fall detection or emergency monitoring unless supported by validated device capabilities.

## 23. Ergonomics and workplace wellness

Implement:

- Desk break reminders
- Standing reminders
- Stretching routines
- Eye comfort breaks
- 20-20-20 reminders
- Workplace posture guidance
- Sedentary time tracking
- Meeting recovery breaks
- Workload awareness
- Focus and rest scheduling
- Work-life balance insights
- Digital fatigue management
- Screen time tracking where supported
- Healthy remote-working routines

Integrate with the existing Livoriyo work and productivity modules.

## 24. Recovery and healthy aging

Implement general wellness features covering:

- Rest day planning
- Exercise recovery
- Sleep recovery
- Mobility
- Flexibility
- Relaxation
- Recovery journaling
- User-reported muscle soreness
- Activity load trends
- Resting heart rate trends
- HRV trends where available
- Sustainable habit development
- Healthy aging education

Do not present unvalidated biological age, longevity predictions or recovery scores as clinical facts.

## 25. AI-powered personal health companion

Extend Livoriyo's existing AI assistant into a dedicated wellness companion.

Support:

- Text conversations
- Voice conversations
- Existing animated 3D avatars
- Personalized morning greetings
- Daily wellness check-ins
- Evening reflections
- Motivational coaching
- Health goal assistance
- Meal planning assistance
- Fitness planning assistance
- Sleep routine assistance
- Health report explanations
- Appointment preparation
- Health data summaries
- Personalized habit suggestions
- Multilingual conversations
- User-controlled personality and tone

Example:

“Good morning! You logged six hours of sleep last night. Would you prefer a lighter workout and an earlier bedtime reminder today?”

The AI must:

- Obtain explicit consent before accessing health data.
- Access only the minimum necessary information.
- Explain why a recommendation was generated.
- Distinguish facts, estimates and general suggestions.
- Avoid diagnosis and treatment decisions.
- Avoid medication changes.
- Avoid fabricated health information.
- Respect user preferences.
- Allow recommendations to be dismissed.
- Never modify schedules or health plans without appropriate user approval.

Build a curated health knowledge retrieval system using reliable sources such as WHO, CDC, NHS, MedlinePlus and relevant national health authorities, subject to licensing and usage terms.

Include source attribution, content review dates and safety controls.

## 26. Intelligent health and productivity integration

This is a major differentiating capability of Livoriyo.

Integrate health intelligence with:

- Daily tasks
- Work schedules
- Student schedules
- Calendar
- Goals
- Habits
- Focus sessions
- Personal projects
- Family activities
- Reminders
- Long-term life planning

Examples:

- Suggest moving nonessential tasks when the user reports fatigue.
- Recommend a break after prolonged study sessions.
- Suggest a lighter exercise session after poor sleep.
- Avoid scheduling conflicting health appointments.
- Include exercise, meals and rest in daily planning.
- Recommend realistic workloads based on user-reported energy.
- Suggest healthier routines during examination periods.
- Identify recurring relationships between sleep and productivity.

Do not treat correlations as proof of causation.

Health-based productivity recommendations must remain optional and user-controlled.

## 27. Predictive wellness planning

Generate configurable wellness plans for:

- Today
- Tomorrow
- Next week
- Next month
- Next quarter
- Next six months
- Next year

Include:

- Fitness objectives
- Sleep routines
- Nutrition habits
- Hydration goals
- Mental wellness activities
- Preventive appointments
- Rest and recovery
- Habit improvement
- Work-life balance

Continuously adapt plans based on user feedback and recorded progress.

Predict schedules and habit needs, not diseases, medical emergencies or life expectancy.

## 28. Health goals and habit management

Support:

- SMART wellness goals
- Custom goals
- Daily goals
- Weekly goals
- Long-term goals
- Habit stacking
- Habit reminders
- Habit streaks
- Flexible rest days
- Habit recovery after missed days
- Milestones
- Personal progress reports
- Goal templates
- AI-assisted goal creation
- Adaptive difficulty
- Goal completion celebrations

Integrate with the existing goal and habit engines instead of duplicating them.

## 29. Gamification and community wellness

Develop optional:

- Wellness XP
- Achievement badges
- Personal milestones
- Walking challenges
- Hydration challenges
- Meditation challenges
- Sleep routine challenges
- Family challenges
- Team challenges
- Virtual wellness journeys
- Avatar rewards
- Cosmetic unlocks
- Collaborative goals
- Private wellness groups
- Community encouragement

Include moderation, reporting, blocking and age-appropriate safety controls.

Avoid public sharing of medical data, body measurements or sensitive health information.

Avoid manipulative streak mechanics and unhealthy competition.

## 30. Wearable and external platform integration

Design a modular integration framework supporting, where APIs and permissions permit:

- Android Health Connect
- Apple HealthKit
- Samsung Health through supported integration paths
- Fitbit
- Garmin
- Google Fit legacy data where supported
- Strava
- Oura
- WHOOP
- Polar
- Withings
- Huawei Health
- Compatible smart scales
- Compatible Bluetooth heart rate monitors
- Compatible fitness trackers

Implement:

- OAuth where applicable
- Permission management
- Background synchronization
- Incremental synchronization
- Conflict resolution
- Data deduplication
- Source prioritization
- Unit conversion
- Time-zone normalization
- Data provenance
- Synchronization status
- Connection revocation
- Import and export
- Retry and error handling

Prioritize free, officially supported integration mechanisms.

Clearly identify integrations requiring paid access, commercial approval, vendor accounts, API credentials or specific hardware.

Do not simulate successful integrations.

## 31. Healthcare interoperability

Where feasible, design optional support for:

- HL7 FHIR
- SMART on FHIR
- Structured health record import
- Standard medical terminology
- Healthcare provider data exchange
- ABDM and ABHA integration for India, subject to applicable approval
- International healthcare data exchange standards

Treat these as separately gated integrations requiring appropriate authorization, regulatory assessment and testing.

## 32. Mobile-specific capabilities

Implement native mobile functionality where supported:

- Home screen widgets
- Quick health logging
- Push notifications
- Local notifications
- Offline operation
- Background synchronization
- Camera-based document scanning
- Barcode scanning
- Biometric authentication
- Health Connect integration
- HealthKit integration
- Bluetooth device connectivity
- GPS activity tracking
- Voice input
- Text-to-speech
- Wearable companion support
- Notification quick actions
- Battery-efficient background tasks

Support Android and iOS architectures where applicable.

Do not build a web-only health module disguised as a fully native mobile experience.

## 33. User experience and visual design

Deliver a premium, elegant, modern, bright and engaging user experience.

The design must not look like a generic AI-generated dashboard.

Use:

- Beautiful health visualization
- Meaningful charts
- Animated progress indicators
- Interactive body illustrations where appropriate
- Elegant typography
- Accessible colour contrast
- Smooth micro-interactions
- Context-aware avatar animations
- Customizable dashboards
- Light and dark themes
- Mobile-first layouts
- Responsive tablet and desktop layouts
- Accessible navigation
- Screen reader compatibility
- Reduced-motion support

Create distinct age-appropriate experiences:

- Children: playful, safe and encouraging.
- Teenagers: colourful, engaging and non-judgmental.
- Adults: elegant, professional and informative.
- Senior citizens: simple, readable and accessible.

Reuse the existing Livoriyo design system wherever possible.

## 34. Health analytics and reports

Implement:

- Daily wellness report
- Weekly wellness report
- Monthly health trends
- Quarterly progress report
- Annual wellness review
- Sleep analytics
- Activity analytics
- Nutrition analytics
- Hydration analytics
- Mood analytics
- Stress trends
- Medication adherence
- Habit consistency
- Health and productivity correlations
- Personal milestones
- Custom date ranges
- Measurement comparison
- User-configurable dashboards

Support export to:

- PDF
- CSV
- Excel-compatible formats
- JSON
- FHIR-compatible formats where applicable

Generate a concise doctor-friendly health summary that users can review before sharing.

Clearly identify self-reported, device-imported and AI-estimated information.

## 35. Free and premium subscription strategy

Integrate with the existing Livoriyo subscription architecture.

### Free tier

Provide meaningful access to:

- Basic health dashboard
- Manual activity tracking
- Water tracking
- Sleep diary
- Basic nutrition logging
- Mood tracking
- Basic habits
- Medication reminders
- Essential health records
- Basic wellness reports
- Essential privacy controls
- Emergency information
- Personal data export and deletion

### Premium tier

Provide additional convenience and personalization:

- Advanced AI wellness coaching
- Premium AI avatars
- Advanced workout generation
- Advanced meal planning
- Advanced analytics
- Personalized wellness reports
- Extended automation
- Additional supported wearable integrations
- Advanced voice interaction
- Premium meditation content
- Advanced family coordination
- Long-term wellness planning

Do not place essential safety information, privacy rights, account deletion or access to existing personal health records behind a paywall.

Use server-side entitlement enforcement.

Support Google Play Billing and Apple In-App Purchase where applicable.

Implement purchase restoration, subscription lifecycle management and transparent pricing.

Do not sell health data or use sensitive health information for targeted advertising.

## 36. Zero additional cost engineering strategy

My preference is to minimize additional development and operational expenses.

Prioritize:

- Existing application infrastructure
- Existing AI integrations
- Open-source libraries
- On-device processing
- Official free APIs
- Public health datasets
- Local OCR where practical
- Efficient caching
- Background job optimization
- AI token optimization
- Rule-based processing where AI is unnecessary
- User-provided API keys where appropriate
- Feature flags for paid integrations

Create a dependency and cost register identifying:

- License
- Commercial usage rights
- Free usage limits
- Hosting requirements
- Expected operating costs
- Vendor approval requirements
- Hardware dependencies
- Alternative implementations

Do not introduce paid services without clearly identifying them and obtaining approval.

Do not bypass API restrictions or licensing requirements.

## 37. Privacy, security and regulatory compliance

Treat all health information as highly sensitive.

Implement:

- Explicit health data consent
- Granular permissions
- Data minimization
- Encryption in transit
- Encryption at rest
- Secure key management
- Secure token storage
- Role-based access control
- Tenant isolation where applicable
- Field-level protection for highly sensitive data
- Audit trails
- Secure file uploads
- Malware scanning
- API rate limiting
- Secure session management
- Biometric application locking
- Data export
- Data deletion
- Consent withdrawal
- Data retention controls
- Secure backups
- Disaster recovery
- Security monitoring
- Redacted application logs

Evaluate applicable requirements under:

- India's Digital Personal Data Protection framework
- GDPR
- UK GDPR
- Applicable US state privacy laws
- HIPAA where legally applicable
- COPPA and other child privacy requirements where applicable
- Google Play health application policies
- Apple App Store health application policies
- Relevant medical device regulations

Do not claim regulatory certification or compliance without appropriate verification.

Prevent health information from being exposed to advertising systems, unnecessary analytics platforms or unauthorized AI providers.

## 38. Medical safety and emergency features

Implement:

- User-configured emergency contacts
- Emergency medical information card
- Allergy information
- Blood group if voluntarily provided
- Medication information
- Local emergency service information
- Appropriate crisis resources
- Clinically reviewed red-flag guidance

Make emergency information accessible without unnecessary subscription restrictions.

Do not claim that Livoriyo is an emergency response service.

Clearly explain limitations of monitoring, alerts and device connectivity.

The application must not independently diagnose, prescribe, change treatments or guarantee detection of medical emergencies.

Separate general wellness functionality from potentially regulated clinical functionality.

## 39. Backend architecture

Extend the existing architecture using appropriate domain boundaries.

Potential domain components include:

- Health Profile
- Health Consent
- Activity
- Fitness
- Nutrition
- Hydration
- Sleep
- Mental Wellness
- Vital Signs
- Medication
- Medical Records
- Preventive Care
- Family Health
- Device Integration
- Health Analytics
- Health Recommendation
- Wellness Planning
- Subscription Entitlements
- Health Notification
- Audit and Security

Use the project's existing architectural conventions.

Implement:

- Versioned APIs
- Database migrations
- Transaction management
- Validation
- Pagination
- Idempotency
- Error handling
- Background processing
- Event-driven integration where appropriate
- Observability
- Performance optimization
- Caching
- Secure authorization
- Data provenance

Avoid unnecessary microservices and architectural complexity.

## 40. Administration and operational management

Extend the existing administration module to support:

- Health feature configuration
- Feature flags
- Integration status
- API health monitoring
- Subscription configuration
- Notification templates
- Health content management
- Content review workflows
- Exercise library management
- Nutrition database management
- Regional configuration
- Safety policy configuration
- Incident management
- Data retention policies
- Consent policy versions
- Localization
- System performance reports

Administrators must not have unrestricted access to users' private health information.

## 41. Localization and internationalization

Support international customers.

Implement:

- Multiple languages
- Metric and imperial units
- Regional food preferences
- Local time zones
- Local date formats
- Region-specific emergency resources
- Region-specific preventive guidance
- Regional privacy requirements
- Accessible translated content

Prioritize English, Hindi, Kannada and Telugu where consistent with the existing localization architecture, while making additional languages easy to introduce.

## 42. Testing and quality engineering

Implement comprehensive automated testing.

Include:

- Unit tests
- Integration tests
- API tests
- End-to-end tests
- Mobile UI tests
- Accessibility tests
- Security tests
- Authorization tests
- Subscription entitlement tests
- Database migration tests
- Offline synchronization tests
- Device integration tests
- Notification tests
- Performance tests
- Data export tests
- Account deletion tests
- AI safety tests
- Medical misinformation tests
- Child safety tests
- Prompt injection tests
- Privacy leakage tests

Use existing test frameworks and appropriate tools such as Playwright, Appium or native mobile testing frameworks.

Test with synthetic health information.

Never use real sensitive user information in test fixtures.

Verify that all existing Livoriyo features continue to work.

## 43. Implementation phases

Execute development in manageable phases.

Phase 1: Architecture analysis, security foundation, consent and health profile.

Phase 2: Unified dashboard, activity, hydration, sleep, mood and habits.

Phase 3: Fitness, workouts, nutrition and meal planning.

Phase 4: Medication, appointments, medical records and laboratory reports.

Phase 5: AI wellness companion, intelligent planning and productivity integration.

Phase 6: Family health, student wellness, senior wellness and optional women's health.

Phase 7: Wearable integrations, mobile sensors and external health platforms.

Phase 8: Advanced analytics, gamification, premium features and internationalization.

Phase 9: Security hardening, accessibility, performance, regulatory assessment and release readiness.

Continue implementing across phases rather than stopping after generating the architecture or initial dashboard.

If blocked by credentials, hardware, paid APIs or regulatory requirements, document the blocker and continue with independent features.

## 44. Mandatory documentation

Create and maintain:

- `HEALTH_MODULE_REQUIREMENTS.md`
- `HEALTH_FEATURE_MATRIX.md`
- `HEALTH_ARCHITECTURE.md`
- `HEALTH_DATABASE_DESIGN.md`
- `HEALTH_API_DOCUMENTATION.md`
- `HEALTH_AI_SAFETY.md`
- `HEALTH_PRIVACY_SECURITY.md`
- `HEALTH_INTEGRATIONS.md`
- `HEALTH_SUBSCRIPTION_MATRIX.md`
- `HEALTH_TEST_REPORT.md`
- `HEALTH_COST_REGISTER.md`
- `HEALTH_RELEASE_CHECKLIST.md`
- `HEALTH_IMPLEMENTATION_STATUS.md`

Maintain a feature traceability matrix containing:

- Feature ID
- Feature description
- Priority
- Platform
- Implementation status
- Backend status
- Frontend status
- Mobile status
- Test status
- Dependency
- Cost
- Safety considerations
- Regulatory considerations
- Known limitations

## 45. Definition of done

A feature is complete only when:

- The user interface is functional.
- Backend functionality is implemented.
- Data is persisted correctly.
- Authorization is enforced.
- Validation is implemented.
- Errors are handled.
- Loading and empty states are implemented.
- Mobile and desktop experiences are verified.
- Accessibility is addressed.
- Automated tests pass.
- Privacy requirements are addressed.
- Relevant documentation is updated.
- Subscription entitlements are enforced where applicable.
- Integration dependencies are verified.
- Known limitations are disclosed.

Do not mark features complete based solely on the presence of a screen, mock data, placeholder APIs or unverified code.

## 46. Final execution instructions

Do not simply respond with suggestions or an implementation plan.

Work directly on the existing Livoriyo repository.

Begin by reading `CLAUDE.md`, analyzing the existing application and creating the feature traceability matrix.

Then proceed with implementation, testing, integration and documentation.

Reuse existing functionality wherever possible.

Make reasonable, reversible architectural decisions independently.

Request approval before introducing paid services, destructive database changes, external data sharing, new regulated clinical capabilities or major architectural replacements.

Preserve all existing functionality.

Maintain an honest implementation status distinguishing:

- Fully implemented and verified
- Implemented but not verified
- Partially implemented
- Blocked by external dependencies
- Requires regulatory or clinical review
- Not implemented

The final objective is to transform Livoriyo into a world-class, commercially viable, AI-powered personal productivity, health, fitness and wellness ecosystem that users can rely on throughout their daily lives.

Begin implementation now.