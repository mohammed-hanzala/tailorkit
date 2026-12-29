/**
 * Skills the app recognizes without AI, grouped by category. Each entry is a name followed by other
 * names for the same thing. To teach the app a new skill, add it here.
 */
const CATALOG: Record<string, string[]> = {
  Languages: [
    "JavaScript | JS | ECMAScript", "TypeScript | TS", "Python | Python 3", "Java", "Kotlin", "Scala",
    "Go | Golang", "Rust", "C", "C++ | CPP", "C# | CSharp | C Sharp", "Ruby", "PHP", "Swift", "Dart",
    "Objective-C", "Perl", "Haskell", "Elixir", "Erlang", "Clojure", "Lua", "R", "MATLAB", "Julia",
    "SQL", "Bash | Shell scripting | Shell scripts", "PowerShell", "VBA", "Solidity", "Assembly",
  ],
  "Web Development": [
    "HTML | HTML5", "CSS | CSS3", "Sass | SCSS", "Tailwind CSS | Tailwind", "Bootstrap", "React | React.js",
    "Next.js | NextJS", "Vue.js | Vue", "Nuxt | Nuxt.js", "Angular | AngularJS", "Svelte | SvelteKit",
    "Redux", "jQuery", "Webpack", "Vite", "Node.js | Node", "Express | Express.js", "NestJS", "Fastify",
    "Django", "Flask", "FastAPI", "Spring Boot | Spring", "Ruby on Rails | Rails", "Laravel",
    ".NET | dotnet", "ASP.NET", "GraphQL", "REST | REST API | REST APIs | RESTful APIs", "gRPC",
    "WebSockets", "WordPress", "Shopify", "Web accessibility | Accessibility | WCAG",
    "Responsive design",
  ],
  Mobile: ["React Native", "Flutter", "Android | Android development", "iOS | iOS development", "SwiftUI", "Jetpack Compose"],
  Databases: [
    "PostgreSQL | Postgres", "MySQL", "MariaDB", "SQLite", "SQL Server | MSSQL", "Oracle Database", "MongoDB | Mongo",
    "Redis", "Cassandra", "DynamoDB", "Firebase", "Firestore", "Elasticsearch", "Neo4j", "Supabase",
    "Relational databases | Relational database | RDBMS", "NoSQL",
  ],
  Cloud: [
    "AWS | Amazon Web Services", "Google Cloud | GCP | Google Cloud Platform", "Azure | Microsoft Azure",
    "AWS Lambda", "Amazon S3", "Heroku", "Vercel", "Docker", "Kubernetes | K8s", "Helm", "Terraform", "Ansible", "Pulumi",
    "CloudFormation", "Serverless | Serverless functions",
    "Cloud platforms | Cloud provider | Cloud providers | Cloud platform | Cloud services | Cloud computing",
    "Infrastructure as code | IaC", "Prometheus", "Grafana", "Datadog", "Splunk", "Nginx",
    "Kafka | Apache Kafka", "RabbitMQ", "Microservices",
  ],
  "Developer Tools": [
    "Git | Version control", "GitHub", "GitLab", "Bitbucket", "GitHub Actions", "GitLab CI", "Jenkins", "CircleCI",
    "Jira", "Confluence", "Postman", "Linux", "Unix", "Selenium", "Cypress", "Playwright", "Jest", "JUnit", "pytest",
  ],
  Practices: [
    "CI/CD | Continuous Integration | CI | Continuous Integration and Delivery | Continuous Delivery",
    "Unit testing | Unit tests", "Automated testing | Test automation | Automated tests",
    "Code review | Code reviews", "Agile", "Scrum", "Kanban", "DevOps", "OOP | OOPs | Object-Oriented Programming",
    "DSA | Data Structures and Algorithms", "Data structures", "Algorithms", "System design", "Networking",
    "Operating Systems", "Security | Cybersecurity | Information security", "Monitoring | Observability",
    "Software development | Software engineering", "Programming | Coding | Programming language | Programming languages",
  ],
  Data: [
    "pandas", "NumPy", "scikit-learn", "TensorFlow", "PyTorch", "Keras", "Spark | Apache Spark", "Hadoop", "Airflow | Apache Airflow",
    "dbt", "Snowflake", "BigQuery", "Redshift", "Databricks", "Tableau", "Power BI", "Looker", "Excel | Microsoft Excel",
    "Power Query", "Google Sheets", "Google Analytics", "SAS", "SPSS", "Statistics",
    "A/B testing | AB testing | Split testing", "Experiment design | Experimental design",
    "Machine learning | ML", "Deep learning", "Natural language processing | NLP", "Computer vision", "Large language models | LLMs",
    "Data analysis | Data analytics", "Data modelling | Data modeling", "Data visualisation | Data visualization",
    "Data warehouse | Cloud data warehouse | Data warehousing", "ETL | ELT", "Data engineering",
    "Dashboards | Building dashboards | Dashboard", "Reporting",
  ],
  Design: [
    "Figma", "Sketch", "Adobe XD", "Photoshop | Adobe Photoshop", "Illustrator | Adobe Illustrator", "InDesign",
    "Canva", "Wireframing", "Prototyping", "User research", "UX design | UX", "UI design | UI",
  ],
  Business: [
    "SEO | Search engine optimisation | Search engine optimization", "Google Ads", "Content marketing", "Email marketing",
    "Social media marketing", "Copywriting", "Salesforce", "HubSpot", "CRM", "SAP", "QuickBooks", "Bookkeeping",
    "Budgeting", "Forecasting", "Financial modelling | Financial modeling", "Customer service", "Project management",
    "Product management", "Stakeholder management", "Microsoft Office | MS Office", "PowerPoint", "Recruitment", "Payroll",
  ],
  "Spoken Languages": [
    "English", "Spanish", "French", "German", "Italian", "Portuguese", "Dutch", "Polish", "Arabic", "Hindi", "Urdu",
    "Bengali", "Tamil", "Mandarin | Chinese", "Japanese", "Korean",
  ],
  "People Skills": [
    "Communication | Communication skills | Written communication | Verbal communication", "Teamwork | Collaboration",
    "Leadership", "Problem solving | Problem-solving", "Time management", "Presentation skills | Presenting findings | Presenting",
    "Mentoring", "Attention to detail",
  ],
};

/** Having any of the listed skills is a good reason to ask about the first. */
const SUGGESTED_BY: Record<string, string[]> = {
  JavaScript: ["TypeScript", "React", "Vue.js", "Angular", "Svelte", "Node.js", "Next.js", "jQuery"],
  "Node.js": ["Express", "Fastify", "NestJS", "Next.js"],
  React: ["Next.js", "React Native", "Redux"],
  "Vue.js": ["Nuxt"],
  Java: ["Spring Boot"],
  "C#": [".NET", "ASP.NET"],
  Python: ["Django", "Flask", "FastAPI", "pandas", "scikit-learn", "PyTorch"],
  HTML: ["React", "Vue.js", "Angular", "Svelte", "WordPress"],
  CSS: ["Sass", "Tailwind CSS", "Bootstrap"],
  SQL: ["PostgreSQL", "MySQL", "SQLite", "SQL Server", "MariaDB", "BigQuery"],
  "Relational databases": ["PostgreSQL", "MySQL", "SQLite", "SQL Server", "MariaDB", "Oracle Database"],
  NoSQL: ["MongoDB", "DynamoDB", "Cassandra", "Redis", "Firestore"],
  AWS: ["AWS Lambda", "Amazon S3", "DynamoDB", "CloudFormation"],
  "Cloud platforms": ["AWS", "Google Cloud", "Azure", "AWS Lambda", "Amazon S3", "Heroku", "Vercel"],
  Serverless: ["AWS Lambda", "Vercel"],
  "Infrastructure as code": ["Terraform", "Pulumi", "CloudFormation", "Ansible"],
  Docker: ["Kubernetes"],
  Git: ["GitHub", "GitLab", "Bitbucket"],
  "CI/CD": ["GitHub Actions", "GitLab CI", "Jenkins", "CircleCI"],
  "GitHub Actions": ["CI/CD"],
  Jenkins: ["CI/CD"],
  "Automated testing": ["Unit testing", "Selenium", "Cypress", "Playwright", "Jest", "JUnit", "pytest"],
  "Unit testing": ["Jest", "JUnit", "pytest"],
  Monitoring: ["Prometheus", "Grafana", "Datadog", "Splunk"],
  Linux: ["Bash", "Unix"],
  REST: ["endpoints", "Express", "FastAPI", "Spring Boot", "Django", "API"],
  "Web accessibility": ["accessible"],
  "Data structures": ["Algorithms", "DSA"],
  Algorithms: ["DSA"],
  DSA: ["Data structures", "Algorithms"],
  Scrum: ["Agile"],
  Agile: ["Scrum", "Kanban"],
  "Machine learning": ["scikit-learn", "TensorFlow", "PyTorch", "Keras", "Deep learning"],
  "Experiment design": ["A/B testing"],
  "Data analysis": ["pandas", "Excel", "Tableau", "Power BI", "Data Analyst"],
  "Data modelling": ["dbt"],
  "Data visualisation": ["Tableau", "Power BI", "Looker", "Dashboards"],
  Dashboards: ["Tableau", "Power BI", "Looker"],
  "Data warehouse": ["BigQuery", "Snowflake", "Redshift", "Databricks"],
  ETL: ["Airflow", "dbt"],
  Reporting: ["Dashboards", "Tableau", "Power BI", "reports"],
  "Presentation skills": ["presented", "presentation"],
  Mentoring: ["mentored", "trained", "tutored", "coached"],
  Leadership: ["led", "captain", "managed a team"],
  "Customer service": ["helped customers", "customer support"],
  "Software development": ["developer", "software engineer", "software engineering"],
  Programming: ["Python", "Java", "JavaScript", "TypeScript", "Go", "C", "C++", "C#", "Ruby", "PHP", "Rust", "Kotlin", "Swift"],
};

/** Broad skills that a job often follows with examples, as in "a cloud provider (AWS or Azure)". */
const BROAD = new Set([
  "Cloud platforms", "Data warehouse", "Relational databases", "NoSQL", "Monitoring", "Infrastructure as code",
  "Git", "CI/CD", "Automated testing", "Machine learning", "Programming", "Data visualisation", "Networking", "Dashboards",
]);

export interface CatalogSkill {
  name: string;
  /** Every accepted name, including the main one. */
  names: string[];
  category: string;
  isBroad: boolean;
  suggestedBy: string[];
}

export const SKILLS: CatalogSkill[] = Object.entries(CATALOG).flatMap(([category, entries]) =>
  entries.map((entry) => {
    const names = entry.split(" | ");
    const name = names[0]!;
    return { name, names, category, isBroad: BROAD.has(name), suggestedBy: SUGGESTED_BY[name] ?? [] };
  }),
);

export const simplifyName = (name: string) => name.toLowerCase().replace(/[\s._-]/g, "");

const SKILL_BY_NAME = new Map(
  SKILLS.flatMap((skill) => skill.names.map((name) => [simplifyName(name), skill] as const)),
);

export const findSkill = (name: string): CatalogSkill | undefined => SKILL_BY_NAME.get(simplifyName(name));
