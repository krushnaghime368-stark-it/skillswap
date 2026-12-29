import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function localDemoApi(): Plugin {
  const now = new Date();
  const iso = (daysOffset = 0) => new Date(now.getTime() + daysOffset * 86400000).toISOString();
  const viewer = {
    id: 'demo-user',
    name: 'Anuradha',
    headline: 'Computer Science Student & Web Developer',
    bio: 'Learning modern frontend frameworks and happy to teach HTML, CSS, and JavaScript.',
    avatar: '',
    education: 'B.Tech. Computer Science',
    interests: 'JavaScript, React, Web Design, UI/UX',
    languages: 'English, Hindi',
    availability: 'Weekdays, Evenings',
    location: 'India',
    onboarded: true,
    role: 'member',
    status: 'active',
  };
  const people = [
    viewer,
    {
      id: 'mentor-1',
      name: 'Priya Sharma',
      headline: 'UI/UX Designer & Design Systems Lead',
      bio: 'Helping engineers build crisp, accessible interfaces in Figma.',
      avatar: '',
      education: 'M.Des. Interaction Design',
      interests: 'Figma, Accessibility, Prototyping',
      languages: 'English, Hindi',
      availability: 'Weekdays, Mornings',
      location: 'Bengaluru',
      onboarded: true,
    },
    {
      id: 'mentor-2',
      name: 'Liam Carter',
      headline: 'Python & Data Science Engineer',
      bio: 'Loves teaching Python automation, pandas, and ML fundamentals.',
      avatar: '',
      education: 'M.Sc. Data Science',
      interests: 'Python, SQL, Machine Learning',
      languages: 'English',
      availability: 'Evenings, Weekends',
      location: 'London',
      onboarded: true,
    },
    {
      id: 'student-1',
      name: 'Anuradha',
      headline: 'Computer Science Student & Web Developer',
      bio: 'Learning modern frontend frameworks and happy to teach HTML, CSS, and JavaScript.',
      avatar: '',
      education: 'B.Tech. Computer Science',
      interests: 'JavaScript, React, Web Design',
      languages: 'English, Hindi',
      availability: 'Weekdays, Evenings',
      location: 'India',
      onboarded: true,
    },
    {
      id: 'student-2',
      name: 'Dipa',
      headline: 'Student & UI/UX Enthusiast',
      bio: 'Passionate about clean user interfaces and learning Python for automation.',
      avatar: '',
      education: 'B.Sc. IT',
      interests: 'UI Design, Figma, Python',
      languages: 'English, Hindi',
      availability: 'Weekdays, Mornings',
      location: 'India',
      onboarded: true,
    },
    {
      id: 'student-3',
      name: 'Gauri',
      headline: 'Student & Data Analytics Learner',
      bio: 'Exploring SQL and data visualization while helping peers with Excel and statistics.',
      avatar: '',
      education: 'B.Sc. Data Science',
      interests: 'SQL, Statistics, Python',
      languages: 'English, Hindi',
      availability: 'Evenings, Weekends',
      location: 'India',
      onboarded: true,
    },
    {
      id: 'student-4',
      name: 'Achal',
      headline: 'Student & Full-Stack Learner',
      bio: 'Building full-stack projects and exchanging Node.js and React tips.',
      avatar: '',
      education: 'B.Tech. IT',
      interests: 'Node.js, TypeScript, React',
      languages: 'English, Hindi',
      availability: 'Weekdays, Evenings',
      location: 'India',
      onboarded: true,
    },
  ];
  const skills = [
    { id: 1, person_id: 'demo-user', name: 'React', category: 'Engineering', direction: 'teach', level: 'Advanced', description: 'Components, hooks, state management, and performance.' },
    { id: 2, person_id: 'demo-user', name: 'TypeScript', category: 'Engineering', direction: 'teach', level: 'Intermediate', description: 'Types, generics, and strict React patterns.' },
    { id: 3, person_id: 'demo-user', name: 'Figma', category: 'Design', direction: 'learn', level: 'Beginner', description: 'Wireframing, auto-layout, and design tokens.' },
    { id: 4, person_id: 'demo-user', name: 'Python', category: 'Data', direction: 'learn', level: 'Beginner', description: 'Scripting, APIs, and data analysis basics.' },
    { id: 5, person_id: 'mentor-1', name: 'Figma', category: 'Design', direction: 'teach', level: 'Advanced', description: 'Design systems, components, and prototyping.' },
    { id: 6, person_id: 'mentor-1', name: 'React', category: 'Engineering', direction: 'learn', level: 'Beginner', description: 'Translating Figma designs into React code.' },
    { id: 7, person_id: 'mentor-2', name: 'Python', category: 'Data', direction: 'teach', level: 'Advanced', description: 'Python fundamentals, pandas, and automation.' },
    { id: 8, person_id: 'mentor-2', name: 'TypeScript', category: 'Engineering', direction: 'learn', level: 'Beginner', description: 'Building typed frontend dashboards.' },
    { id: 9, person_id: 'student-1', name: 'JavaScript', category: 'Engineering', direction: 'teach', level: 'Intermediate', description: 'DOM manipulation, ES6+, and async programming.' },
    { id: 10, person_id: 'student-1', name: 'React', category: 'Engineering', direction: 'learn', level: 'Beginner', description: 'Building interactive component-based UIs.' },
    { id: 11, person_id: 'student-2', name: 'Figma', category: 'Design', direction: 'teach', level: 'Intermediate', description: 'Wireframes, layouts, and interactive prototypes.' },
    { id: 12, person_id: 'student-2', name: 'Python', category: 'Data', direction: 'learn', level: 'Beginner', description: 'Core Python syntax and scripting basics.' },
    { id: 13, person_id: 'student-3', name: 'SQL', category: 'Data', direction: 'teach', level: 'Intermediate', description: 'Queries, joins, and relational database design.' },
    { id: 14, person_id: 'student-3', name: 'Python', category: 'Data', direction: 'learn', level: 'Beginner', description: 'Using pandas for data exploration.' },
    { id: 15, person_id: 'student-4', name: 'Node.js', category: 'Engineering', direction: 'teach', level: 'Intermediate', description: 'REST APIs, Express, and backend fundamentals.' },
    { id: 16, person_id: 'student-4', name: 'TypeScript', category: 'Engineering', direction: 'learn', level: 'Beginner', description: 'Adding strong types to full-stack apps.' },
    { id: 17, person_id: 'demo-user', name: 'Tailwind CSS', category: 'Design', direction: 'teach', level: 'Advanced', description: 'Responsive layouts, design systems, and utility-first styling.' },
    { id: 18, person_id: 'demo-user', name: 'Git & GitHub', category: 'Engineering', direction: 'teach', level: 'Intermediate', description: 'Branching, pull requests, and collaborative workflows.' },
    { id: 19, person_id: 'demo-user', name: 'Next.js', category: 'Engineering', direction: 'learn', level: 'Beginner', description: 'App Router, server components, and full-stack React.' },
    { id: 20, person_id: 'student-1', name: 'HTML & CSS', category: 'Design', direction: 'teach', level: 'Advanced', description: 'Semantic markup, Flexbox, and CSS Grid layouts.' },
    { id: 21, person_id: 'student-2', name: 'UI Prototyping', category: 'Design', direction: 'teach', level: 'Intermediate', description: 'Interactive flows, micro-interactions, and user testing.' },
    { id: 22, person_id: 'student-3', name: 'Data Visualization', category: 'Data', direction: 'teach', level: 'Intermediate', description: 'Charts, dashboards, and storytelling with data.' },
    { id: 23, person_id: 'student-4', name: 'Docker', category: 'DevOps', direction: 'teach', level: 'Beginner', description: 'Containers, Dockerfiles, and local dev setups.' },
    { id: 24, person_id: 'mentor-1', name: 'Accessibility', category: 'Design', direction: 'teach', level: 'Advanced', description: 'WCAG guidelines, keyboard navigation, and screen readers.' },
    { id: 25, person_id: 'mentor-2', name: 'Machine Learning', category: 'Data', direction: 'teach', level: 'Intermediate', description: 'Regression, classification, and scikit-learn basics.' },
    { id: 26, person_id: 'student-3', name: 'Excel & Analytics', category: 'Business', direction: 'teach', level: 'Advanced', description: 'Pivot tables, formulas, and KPI reporting.' },
  ];
  const exchanges = [
    { id: 1, sender: 'demo-user', recipient: 'student-1', offered: 'React', wanted: 'JavaScript', message: 'Would love to exchange React hooks tips for advanced JavaScript help!', status: 'accepted', created_at: iso(-3) },
    { id: 2, sender: 'student-2', recipient: 'demo-user', offered: 'Figma', wanted: 'Python', message: 'Happy to share Figma prototyping tips in exchange for Python basics.', status: 'pending', created_at: iso(-1) },
    { id: 3, sender: 'student-3', recipient: 'demo-user', offered: 'SQL', wanted: 'Python', message: 'Let’s swap SQL joins practice for Python automation!', status: 'pending', created_at: iso(-2) },
    { id: 4, sender: 'student-4', recipient: 'demo-user', offered: 'Node.js', wanted: 'TypeScript', message: 'Can help with Node.js APIs while learning TypeScript types.', status: 'accepted', created_at: iso(-4) },
  ];
  const sessions = [
    { id: 1, host: 'student-2', partner: 'demo-user', title: 'Figma Auto-Layout Deep Dive', starts_at: iso(1), duration: 60, status: 'scheduled', notes: 'Bring a sample landing page wireframe.', resources: 'Figma community kit', meet_url: '', skill: 'Figma' },
    { id: 2, host: 'demo-user', partner: 'student-1', title: 'React Hooks Walkthrough', starts_at: iso(-2), duration: 45, status: 'completed', notes: 'Covered useState, useEffect, and custom hooks.', resources: 'React Docs', meet_url: '', skill: 'React' },
    { id: 3, host: 'student-4', partner: 'demo-user', title: 'Node.js REST API Basics', starts_at: iso(2), duration: 60, status: 'scheduled', notes: 'Walk through Express routes and middleware.', resources: 'Node.js Guide', meet_url: '', skill: 'Node.js' },
  ];
  const activity = [
    { id: 1, person_id: 'demo-user', kind: 'credit', title: 'Completed teaching session', detail: 'React Hooks Walkthrough with Anuradha', amount: 45, happened_at: iso(-2) },
    { id: 2, person_id: 'demo-user', kind: 'notification', title: 'New exchange request', detail: 'Dipa wants to exchange Figma for Python', amount: 0, happened_at: iso(-1) },
    { id: 3, person_id: 'demo-user', kind: 'notification', title: 'New exchange request', detail: 'Gauri wants to exchange SQL for Python', amount: 0, happened_at: iso(-2) },
    { id: 4, person_id: 'demo-user', kind: 'credit', title: 'Accepted skill exchange', detail: 'Node.js ↔ TypeScript with Achal', amount: 20, happened_at: iso(-4) },
    { id: 5, person_id: 'demo-user', kind: 'learning', title: 'Figma study session', detail: 'Auto-layout practice', amount: 90, happened_at: iso(0) },
    { id: 6, person_id: 'demo-user', kind: 'teaching', title: 'React mentoring', detail: 'Hooks Q&A', amount: 60, happened_at: iso(0) },
    { id: 7, person_id: 'demo-user', kind: 'learning', title: 'Python basics', detail: 'Lists and dicts', amount: 120, happened_at: iso(-1) },
    { id: 8, person_id: 'demo-user', kind: 'teaching', title: 'Tailwind CSS review', detail: 'Responsive grid', amount: 60, happened_at: iso(-1) },
    { id: 9, person_id: 'demo-user', kind: 'learning', title: 'SQL joins practice', detail: 'Session with Gauri', amount: 75, happened_at: iso(-2) },
    { id: 10, person_id: 'demo-user', kind: 'teaching', title: 'JavaScript async', detail: 'Promises & fetch', amount: 90, happened_at: iso(-3) },
    { id: 11, person_id: 'demo-user', kind: 'learning', title: 'Node.js API routing', detail: 'Session with Achal', amount: 105, happened_at: iso(-3) },
    { id: 12, person_id: 'demo-user', kind: 'learning', title: 'Next.js docs', detail: 'App Router', amount: 60, happened_at: iso(-8) },
    { id: 13, person_id: 'demo-user', kind: 'teaching', title: 'Git & GitHub basics', detail: 'Pull requests', amount: 90, happened_at: iso(-9) },
    { id: 14, person_id: 'demo-user', kind: 'learning', title: 'UI Prototyping', detail: 'Interactive flows', amount: 120, happened_at: iso(-10) },
    { id: 15, person_id: 'demo-user', kind: 'teaching', title: 'HTML & CSS layout', detail: 'Flexbox workshop', amount: 60, happened_at: iso(-11) },
    { id: 16, person_id: 'demo-user', kind: 'learning', title: 'Data Visualization', detail: 'Recharts practice', amount: 90, happened_at: iso(-15) },
    { id: 17, person_id: 'demo-user', kind: 'teaching', title: 'TypeScript props', detail: 'Component typing', amount: 75, happened_at: iso(-16) },
    { id: 18, person_id: 'demo-user', kind: 'learned', title: 'Learned skill', detail: 'Figma', amount: 0, happened_at: iso(-1) },
    { id: 19, person_id: 'demo-user', kind: 'learned', title: 'Learned skill', detail: 'SQL', amount: 0, happened_at: iso(-2) },
    { id: 20, person_id: 'demo-user', kind: 'learned', title: 'Learned skill', detail: 'Node.js', amount: 0, happened_at: iso(-3) },
    { id: 21, person_id: 'demo-user', kind: 'taught', title: 'Taught skill', detail: 'React', amount: 0, happened_at: iso(-2) },
    { id: 22, person_id: 'demo-user', kind: 'taught', title: 'Taught skill', detail: 'Tailwind CSS', amount: 0, happened_at: iso(-1) },
    { id: 23, person_id: 'demo-user', kind: 'taught', title: 'Taught skill', detail: 'Git & GitHub', amount: 0, happened_at: iso(-9) },
  ];
  const workspace = { viewer, people, skills, exchanges, sessions, activity, demo: true, date: iso(0) };

  return {
    name: 'local-demo-api',
    configureServer(server) {
      server.middlewares.use('/api', (req, res, next) => {
        const path = (req.url || '/').split('?')[0];
        res.setHeader('Content-Type', 'application/json');
        if (path === '/workspace') {
          res.end(JSON.stringify(workspace));
          return;
        }
        if (path === '/messages') {
          res.end(JSON.stringify([
            { id: 1, sender: 'student-1', recipient: 'demo-user', content: 'Thanks for the React hooks session! Ready to go over JavaScript next?', created_at: iso(-1) },
            { id: 2, sender: 'student-2', recipient: 'demo-user', content: 'Hi! Looking forward to our Figma auto-layout session tomorrow.', created_at: iso(-1) },
          ]));
          return;
        }
        if (path === '/community') {
          res.end(JSON.stringify([
            { id: 1, author: 'student-3', title: 'SQL Practice Tips from Gauri', body: 'Start with INNER JOIN and GROUP BY on small sample tables before tackling subqueries.', kind: 'tip', parent_id: null, status: 'open', created_at: iso(-2) },
            { id: 2, author: 'student-4', title: 'Building Clean REST APIs with Node.js', body: 'Keep route handlers thin and validate inputs early for easier debugging.', kind: 'tip', parent_id: null, status: 'open', created_at: iso(-3) },
          ]));
          return;
        }
        if (path === '/assistant') {
          res.end(JSON.stringify([
            { id: 1, skill: 'Figma', stage: 'Foundations', title: 'Auto-layout & Constraints', description: 'Learn responsive frames and component variants.', url: 'https://help.figma.com', position: 1 },
          ]));
          return;
        }
        if (req.method === 'GET') {
          res.end(JSON.stringify([]));
          return;
        }
        res.statusCode = 401;
        res.end(JSON.stringify({ error: 'Local demo mode is read-only. Add Supabase credentials to .env to save changes.' }));
        void next;
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins = [react(), tailwindcss(), localDemoApi()];
  try {
    // @ts-expect-error Optional dev-only source tagging plugin
    const m = await import('./.vite-source-tags.js');
    plugins.push(m.sourceTags());
  } catch {
    // Optional plugin not available
  }

  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NEXT_PUBLIC_']);
  const processEnvDefines: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    processEnvDefines[`process.env.${key}`] = JSON.stringify(value);
  }

  return {
    plugins,
    server: { host: true, allowedHosts: true as const },
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: processEnvDefines,
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ['recharts'],
            motion: ['framer-motion'],
            supabase: ['@supabase/supabase-js'],
          },
        },
      },
    },
  };
})
