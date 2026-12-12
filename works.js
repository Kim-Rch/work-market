// Every kind of work, in display order. Used by the storefront, the gallery pages and Studio.
// slug: the address, /gallery/<slug>. label: what is shown, and what Studio saves as the category.
// old: earlier category names that still belong here.
const WORKS = [
  {slug: 'Landing-Page', label: 'Landing pages', group: 'Websites'},
  {slug: 'Web-Design', label: 'Web design', group: 'Websites', old: ['Website', 'Websites']},
  {slug: 'Company-Profile', label: 'Company profiles', group: 'Websites'},
  {slug: 'Online-Store', label: 'Online stores', group: 'Websites'},
  {slug: 'Web-App', label: 'Web apps', group: 'Websites'},
  {slug: 'Case-Study', label: 'Case studies', group: 'UI/UX', old: ['UI/UX Case Study']},
  {slug: 'Redesign', label: 'Redesigns', group: 'UI/UX'},
  {slug: 'Design-Gallery', label: 'Design gallery', group: 'UI/UX'},
  {slug: 'Game-Mod', label: 'Game mods', group: 'Other projects', old: ['Games Mod']},
  {slug: 'Random-Tool', label: 'Random tools', group: 'Other projects'},
  {slug: 'Hobby-Project', label: 'Hobby projects', group: 'Other projects', old: ['Others']},
  {slug: 'Graphic-Design', label: 'Graphic design', group: 'Other projects'},
];
const WORK_GROUPS = [...new Set(WORKS.map(work => work.group))];
const workFor = category => WORKS.find(work => work.label === category || work.old?.includes(category));
