/**
 * 🤖 Autoresponder System — Nyrox Community
 * Features: keyword triggers, regex, embed responses, cooldowns, channel whitelists/blacklists
 */

const { EmbedBuilder } = require("discord.js");

// Runtime autoresponder rules (populated from config + runtime additions)
let rules = [];
const cooldowns = new Map(); // `${guildId}_${userId}_${ruleId}` → timestamp

function init(client) {
  const config = client.config;

  // Load rules from config
  if (config.autoresponder && Array.isArray(config.autoresponder)) {
    rules = config.autoresponder.map((r, i) => ({
      id: `cfg_${i}`,
      ...r,
      cooldown: r.cooldown || 10, // seconds
      allowedChannels: r.allowedChannels || [],
      blockedChannels: r.blockedChannels || [],
      requireRole: r.requireRole || null,
      replyType: r.replyType || "text", // text | embed
      deleteOriginal: r.deleteOriginal || false,
      enabled: r.enabled !== false,
    }));
  }

  client.on("messageCreate", async (message) => {
    if (message.author.bot) return;
    if (!message.guild) return;
    if (!message.content) return;

    for (const rule of rules) {
      if (!rule.enabled) continue;

      // Channel filter
      if (
        rule.allowedChannels.length > 0 &&
        !rule.allowedChannels.includes(message.channel.id)
      )
        continue;
      if (rule.blockedChannels.includes(message.channel.id)) continue;

      // Role filter
      if (rule.requireRole) {
        const member = message.member;
        if (!member || !member.roles.cache.has(rule.requireRole)) continue;
      }

      // Match trigger
      const content = rule.caseSensitive
        ? message.content
        : message.content.toLowerCase();
      const trigger = rule.caseSensitive
        ? rule.trigger
        : rule.trigger.toLowerCase();

      let matched = false;

      if (rule.matchType === "exact") {
        matched = content === trigger;
      } else if (rule.matchType === "startsWith") {
        matched = content.startsWith(trigger);
      } else if (rule.matchType === "endsWith") {
        matched = content.endsWith(trigger);
      } else if (rule.matchType === "regex") {
        try {
          matched = new RegExp(rule.trigger, rule.caseSensitive ? "" : "i").test(
            message.content
          );
        } catch {
          continue;
        }
      } else {
        // Default: includes
        matched = content.includes(trigger);
      }

      if (!matched) continue;

      // Cooldown check
      const cooldownKey = `${message.guild.id}_${message.author.id}_${rule.id}`;
      const now = Date.now();
      if (cooldowns.has(cooldownKey)) {
        const last = cooldowns.get(cooldownKey);
        if (now - last < rule.cooldown * 1000) continue;
      }
      cooldowns.set(cooldownKey, now);

      // Delete original if configured
      if (rule.deleteOriginal) {
        await message.delete().catch(() => {});
      }

      // Send response
      if (rule.replyType === "embed" && rule.embed) {
        const embed = new EmbedBuilder()
          .setTitle(rule.embed.title || null)
          .setDescription(
            rule.embed.description?.replace("{user}", message.author.toString()) || null
          )
          .setColor(rule.embed.color || "#5865F2");

        if (rule.embed.footer)
          embed.setFooter({ text: rule.embed.footer });
        if (rule.embed.thumbnail)
          embed.setThumbnail(rule.embed.thumbnail);
        if (rule.embed.image)
          embed.setImage(rule.embed.image);

        await message.reply({ embeds: [embed] }).catch(() => {});
      } else {
        const response = rule.response
          .replace("{user}", message.author.toString())
          .replace("{username}", message.author.username)
          .replace("{server}", message.guild.name)
          .replace("{channel}", message.channel.toString());

        await message.reply({ content: response, allowedMentions: { repliedUser: false } }).catch(() => {});
      }

      if (rule.stopProcessing !== false) break; // stop at first match
    }
  });

  console.log(`  📝 Autoresponder loaded with ${rules.length} rule(s)`);
}

// ── Runtime Rule Management ────────────────────────────────────────────────────

function addRule(rule) {
  const id = `runtime_${Date.now()}`;
  const newRule = {
    id,
    matchType: "includes",
    caseSensitive: false,
    cooldown: 10,
    allowedChannels: [],
    blockedChannels: [],
    requireRole: null,
    replyType: "text",
    deleteOriginal: false,
    enabled: true,
    stopProcessing: true,
    ...rule,
    id,
  };
  rules.push(newRule);
  return newRule;
}

function removeRule(id) {
  const idx = rules.findIndex((r) => r.id === id);
  if (idx === -1) return false;
  rules.splice(idx, 1);
  return true;
}

function getRules() {
  return [...rules];
}

function toggleRule(id, enabled) {
  const rule = rules.find((r) => r.id === id);
  if (!rule) return false;
  rule.enabled = enabled;
  return true;
}

module.exports = { init, addRule, removeRule, getRules, toggleRule };
