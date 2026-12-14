export type Mode = "online" | "offline";
export type Phase = "joining" | "exchange" | "review" | "revealed";

export interface GiftPreferences {
  likes: string;
  avoid: string;
}

export const MAX_GIFT_PHOTOS = 5;

export interface GiftRecord {
  caption: string;
  photo: boolean;
  version: number;
  photos?: string[];
}

export function giftPhotoIds(gift?: GiftRecord) {
  return [...(gift?.photo ? ["legacy"] : []), ...(gift?.photos ?? [])];
}

export interface Member {
  id: string;
  name: string;
  address: string;
  tokenHash: string;
  preferences?: GiftPreferences;
  recipient?: string;
  shipped: boolean;
  gift?: GiftRecord;
  guess?: string;
}

export interface Reaction {
  author: string;
  gift: string;
  comment?: string;
  score?: number;
}

export interface Exchange {
  id: string;
  name: string;
  description: string;
  budget: string;
  deadline: string;
  mode: Mode;
  phase: Phase;
  organizer: string;
  members: Member[];
  reactions: Reaction[];
  revealed?: { giver: string; recipient: string }[];
}

export function view(exchange: Exchange, member?: Member) {
  const { id, name, description, budget, deadline, mode, phase } = exchange;
  const recipient = exchange.members.find(person => person.id === member?.recipient);
  return {
    id, name, description, budget, deadline, mode, phase,
    memberCount: exchange.members.length,
    availableSlots: !member && mode === "offline" && phase === "joining"
      ? exchange.members.filter(person => !person.tokenHash).map(({ id, name }) => ({ id, name }))
      : [],
    members: member ? exchange.members.map(person => ({
      id: person.id, name: person.name, shipped: person.shipped, gift: person.gift,
      guessed: Boolean(person.guess), joined: Boolean(person.tokenHash),
    })) : [],
    reactions: member ? exchange.reactions.map(reaction => ({
      ...reaction,
      score: phase === "revealed" || reaction.author === member.id ? reaction.score : undefined,
    })) : [],
    revealed: member ? exchange.revealed : undefined,
    me: member ? {
      id: member.id, name: member.name, address: mode === "online" ? member.address : undefined,
      preferences: member.preferences,
      organizer: member.id === exchange.organizer, guess: member.guess,
      recipient: recipient && {
        id: recipient.id, name: recipient.name,
        address: mode === "online" ? recipient.address : undefined,
        preferences: recipient.preferences,
      },
    } : undefined,
  };
}

export type ExchangeView = ReturnType<typeof view>;
