import { extractText } from '../utils/fileParser.js';
import * as resumeService from '../services/resumeService.js';

const SECTION_NAMES = {
  summary: ['summary', 'professional summary', 'profile', 'objective'],
  education: ['education', 'academic background'],
  skills: ['skills', 'technical skills', 'core competencies'],
  experience: ['experience', 'work experience', 'employment'],
  projects: ['projects', 'personal projects', 'academic projects'],
  certifications: ['certifications', 'certificates'],
};

const EXTRA_HEADINGS_REGEX = /^(achievements|interests|technical skills|languages|tools|web|databases|concepts)$/i;
const DATE_RANGE_REGEX = /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4})\s*[–-]\s*((?:Present)|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4})/i;
const TRAILING_DATE_REGEX = /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}.*$/i;
const TECH_KEYWORDS_REGEX = /(?:React(?:\.js)?|Node\.js|MongoDB|Express(?:\.js)?|Python|Java|C\+\+?|SQL|PostgreSQL|MySQL|Spring Boot|n8n|Meta Graph API|Google Apps Script)/gi;

function extractPersonalInfo(rawText, lines) {
  const email = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phone = rawText.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.trim() || '';
  const full_name = lines.find(
    (line) => line.length <= 80 && !/@|https?:\/\/|\d{3}/.test(line) && !/resume|curriculum vitae/i.test(line)
  ) || '';

  return { full_name, email, phone };
}

function findSectionKey(normalizedHeading) {
  for (const [key, labels] of Object.entries(SECTION_NAMES)) {
    if (labels.includes(normalizedHeading)) return key;
  }
  return null;
}

function groupLinesBySection(lines) {
  const sections = {};
  let activeSection = '';

  for (const line of lines) {
    const normalized = line.replace(/[:\-–]+$/, '').toLowerCase();
    const matchedSection = findSectionKey(normalized);

    if (matchedSection) {
      activeSection = matchedSection;
      sections[activeSection] = [];
      continue;
    }

    // Sub-headings like "Languages" or "Tools" stop capturing into the previous section;
    // "Technical Skills" keeps appending into the skills section.
    if (EXTRA_HEADINGS_REGEX.test(normalized)) {
      activeSection = normalized === 'technical skills' ? 'skills' : '';
      if (activeSection) sections[activeSection] ||= [];
      continue;
    }

    if (activeSection) {
      sections[activeSection].push(line);
    }
  }

  return Object.fromEntries(
    Object.entries(sections).map(([key, sectionLines]) => [key, sectionLines.join('\n').trim()])
  );
}

function formatMonthYear(value) {
  const year = value?.match(/\d{4}/)?.[0];
  if (!year) return '';
  if (/^\d{4}$/.test(value.trim())) return year;

  const month = String(new Date(`${value} 1`).getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function parseDateRange(text) {
  const match = text.match(DATE_RANGE_REGEX);
  if (!match) {
    return { start_date: null, end_date: null, is_current: false };
  }

  const isCurrent = /^present$/i.test(match[2]);
  return {
    start_date: formatMonthYear(match[1]),
    end_date: isCurrent ? null : formatMonthYear(match[2]),
    is_current: isCurrent,
  };
}

function groupSectionEntries(text) {
  if (!text) return [];

  const entries = [];
  let currentEntry = null;

  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const isBullet = /^[•*-]/.test(line);
    const hasHeaderSeparator = /\s+[—–]\s+/.test(line);
    const cleanLine = line.replace(/^[•*-]\s*/, '');

    if ((!isBullet && hasHeaderSeparator) || (!isBullet && !currentEntry)) {
      currentEntry = { heading: cleanLine, details: [] };
      entries.push(currentEntry);
    } else if (currentEntry) {
      currentEntry.details.push(cleanLine);
    }
  }

  return entries;
}

function parseSkills(text) {
  if (!text) return [];

  const items = [];
  for (const line of text.split(/\r?\n/)) {
    // Strip category prefix like "Languages: Java, Python" -> "Java, Python"
    const valuePart = line.includes(':') ? line.slice(line.indexOf(':') + 1) : line;
    // Split on commas (ignoring commas inside parentheses), semicolons, pipes, or bullets
    for (const rawSkill of valuePart.split(/,(?![^()]*\))|[;|•]+/)) {
      const skill = rawSkill.trim();
      if (skill && skill.length <= 100) {
        items.push(skill);
      }
    }
  }
  return items;
}

function parseEducation(text) {
  if (!text) return [];

  const grade = text.match(/(?:CGPA|GPA):\s*([\d.]+(?:\s*\/\s*[\d.]+)?)/i)?.[1]?.slice(0, 20) || '';

  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && /[—–-]/.test(line))
    .map((line) => {
      const parts = line.match(/^(.+?)\s+[—–-]\s+(.+)$/);
      const degreeText = parts?.[1] || line;
      const rightSide = parts?.[2] || '';
      const dates = parseDateRange(rightSide);
      const institution = rightSide.replace(TRAILING_DATE_REGEX, '').trim().slice(0, 200);
      const [degree = '', field_of_study = ''] = degreeText.split(/\s+in\s+/i);

      return {
        institution,
        degree,
        field_of_study,
        start_date: dates.start_date,
        end_date: dates.end_date,
        grade,
      };
    });
}

function parseExperience(text) {
  return groupSectionEntries(text).map(({ heading, details }) => {
    const parts = heading.match(/^(.+?)\s+[—–]\s+(.+)$/);
    const role = (parts?.[1] || heading).slice(0, 150);
    const companyWithDate = parts?.[2] || '';
    const dates = parseDateRange(companyWithDate);
    const company = companyWithDate.replace(TRAILING_DATE_REGEX, '').trim().slice(0, 200);

    return {
      company,
      role,
      ...dates,
      description: details.join(' '),
    };
  });
}

function parseProjects(text) {
  return groupSectionEntries(text).map(({ heading, details }) => {
    const [title = '', ...metadataSegments] = heading.split(/\s+[—–]\s+/);
    const techMatches = metadataSegments.slice(1).join(' ').match(TECH_KEYWORDS_REGEX) || [];

    return {
      title: title.slice(0, 200),
      description: [metadataSegments.join(' '), ...details].filter(Boolean).join(' '),
      tech_stack: [...new Set(techMatches)],
    };
  });
}

function parseCertifications(text) {
  if (!text) return [];

  return text
    .split(/\s*[·•|]\s*/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((name) => ({
      name: name.slice(0, 200),
      issuer: '',
      issue_date: null,
    }));
}

export function extractStructuredResume(rawText) {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const sections = groupLinesBySection(lines);

  return {
    personal_info: extractPersonalInfo(rawText, lines),
    summary: sections.summary || '',
    education: parseEducation(sections.education || ''),
    experience: parseExperience(sections.experience || ''),
    projects: parseProjects(sections.projects || ''),
    skills: parseSkills(sections.skills || ''),
    certifications: parseCertifications(sections.certifications || ''),
  };
}

export async function uploadResume(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const rawText = await extractText(req.file.buffer, req.file.mimetype);
    
    if (!rawText || rawText.length < 50) {
      return res.status(400).json({ message: 'Could not extract sufficient text from document' });
    }
    
    // Deterministic extraction keeps upload available when local AI is unavailable.
    const data = extractStructuredResume(rawText);
    const resume = await resumeService.createResumeFromImport(req.user.id, data, req.file);
    res.status(201).json({ message: 'Resume extracted and saved', resumeId: resume.id, data });
  } catch (error) {
    console.error('[UploadController] uploadResume:', error.message);
    res.status(error.status || (error.code === 'LIMIT_FILE_SIZE' ? 413 : 500)).json({ message: error.message || 'An unexpected error occurred during upload' });
  }
}
