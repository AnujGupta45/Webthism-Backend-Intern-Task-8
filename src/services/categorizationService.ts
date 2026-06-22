interface CategorizationRule {
  category: string;
  keywords: string[];
  tags: string[];
}

const RULES: CategorizationRule[] = [
  {
    category: 'Plumbing',
    keywords: ['plumb', 'leak', 'pipe', 'drain', 'clog', 'sink', 'toilet', 'faucet', 'water heater', 'shower', 'bathtub', 'sewer'],
    tags: ['plumbing', 'repair', 'leak-fix', 'installation'],
  },
  {
    category: 'Cleaning',
    keywords: ['clean', 'maid', 'housekeeping', 'vacuum', 'dust', 'sweep', 'carpet', 'janitor', 'disinfect', 'window clean'],
    tags: ['cleaning', 'housekeeping', 'maid-service', 'sanitization'],
  },
  {
    category: 'Web Development',
    keywords: ['website', 'app', 'software', 'web dev', 'react', 'node', 'javascript', 'wordpress', 'e-commerce', 'frontend', 'backend', 'coding', 'html', 'css'],
    tags: ['web-development', 'software-dev', 'coding', 'design'],
  },
  {
    category: 'Landscaping',
    keywords: ['lawn', 'garden', 'mow', 'yard', 'tree', 'grass', 'sprinkler', 'trim', 'landscaping', 'fence', 'weeds', 'patio'],
    tags: ['lawn-care', 'gardening', 'outdoor', 'landscaping'],
  },
  {
    category: 'Painting',
    keywords: ['paint', 'drywall', 'wallpaper', 'stain', 'interior paint', 'exterior paint', 'decorator', 'plaster'],
    tags: ['painting', 'renovation', 'wall-repair', 'interior-design'],
  },
  {
    category: 'Marketing',
    keywords: ['marketing', 'seo', 'ads', 'facebook', 'instagram', 'campaign', 'google ad', 'social media', 'copywrite', 'branding', 'sales'],
    tags: ['digital-marketing', 'seo-optimization', 'advertising', 'branding'],
  },
];

export interface CategorizationResult {
  category: string;
  tags: string[]; // Return as string array
}

export function autoCategorizeLead(description: string): CategorizationResult {
  if (!description) {
    return { category: 'General Services', tags: [] };
  }

  const normalizedText = description.toLowerCase();
  
  let bestMatch: CategorizationRule | null = null;
  let maxMatches = 0;

  for (const rule of RULES) {
    let matchCount = 0;
    for (const keyword of rule.keywords) {
      // Use word boundaries or simple substring count
      const regex = new RegExp(`\\b${keyword}\\b|${keyword}`, 'gi');
      const matches = normalizedText.match(regex);
      if (matches) {
        matchCount += matches.length;
      }
    }

    if (matchCount > maxMatches) {
      maxMatches = matchCount;
      bestMatch = rule;
    }
  }

  if (bestMatch && maxMatches > 0) {
    // Generate context-aware specific tags based on keywords found
    const detectedTags = bestMatch.tags.slice(); // Copy defaults
    
    // Add specific matching keywords as tags if not already present
    for (const keyword of bestMatch.keywords) {
      if (normalizedText.includes(keyword) && !detectedTags.includes(keyword)) {
        // Limit tags to single-word keywords for clean tagging
        if (!keyword.includes(' ') && keyword.length >= 3) {
          detectedTags.push(keyword);
        }
      }
    }

    return {
      category: bestMatch.category,
      tags: detectedTags.slice(0, 5), // Cap at 5 tags
    };
  }

  // Fallback
  return {
    category: 'General Services',
    tags: ['general-request'],
  };
}
