export type PerkCategory = 'aesthetic' | 'boost' | 'utility' | 'mastery';

export interface Perk {
  id: string;
  name: string;
  description: string;
  icon: string;
  tierRequired: string; // e.g. 'Initiate', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'
  minLevel: number;
  minRating: number;
  effect: string;
  category: PerkCategory;
}

