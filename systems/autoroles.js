/**
 * 🏷️ Auto Roles System — Nyrox Community
 * Features: Auto-assign roles on join, delay support, bot protection, logging
 */

const { EmbedBuilder } = require("discord.js");

function init(client) {
  const config = client.config;

  client.on("guildMemberAdd", async (member) => {
    if (!config.autoRoles?.enabled) return;
    if (member.user.bot) return; // Don't auto-role bots

    const roleIds = config.autoRoles.roles || [];
    const delay = config.autoRoles.delay || 0;

    const assign = async () => {
      const added = [];

      for (const roleId of roleIds) {
        const role = member.guild.roles.cache.get(roleId);
        if (!role) {
          console.warn(`⚠️  Auto-role: Role ${roleId} not found in guild`);
          continue;
        }

        const botMember = member.guild.members.cache.get(client.user.id);
        if (role.position >= botMember.roles.highest.position) {
          console.warn(`⚠️  Auto-role: Cannot assign "${role.name}" — hierarchy issue`);
          continue;
        }

        await member.roles.add(role).catch((err) => {
          console.error(`❌ Auto-role error for ${member.user.tag}:`, err.message);
        });

        added.push(role.name);
      }

      if (added.length > 0) {
        console.log(`✅ Auto-roles assigned to ${member.user.tag}: ${added.join(", ")}`);
        await logAutoRole(client, member, added);
      }
    };

    if (delay > 0) {
      setTimeout(assign, delay);
    } else {
      await assign();
    }
  });
}

async function logAutoRole(client, member, roles) {
  const config = client.config;
  const logChannel = client.channels.cache.get(config.channels.logs);
  if (!logChannel) return;

  const embed = new EmbedBuilder()
    .setTitle("🏷️ Auto-Roles Assigned")
    .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
    .addFields(
      {
        name: "Member",
        value: `${member} (${member.user.tag})`,
        inline: true,
      },
      {
        name: "Roles Given",
        value: roles.map((r) => `\`${r}\``).join(", "),
        inline: true,
      }
    )
    .setColor("#5865F2")
    .setTimestamp();

  await logChannel.send({ embeds: [embed] }).catch(() => {});
}

module.exports = { init };
