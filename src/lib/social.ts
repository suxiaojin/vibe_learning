import { Prisma } from "@prisma/client";
import { BuddyError } from "@/lib/buddies";
import { prisma } from "@/lib/prisma";
import { getMedalLevel, getMedalRule } from "@/lib/rewards";
import { getSystemSettings } from "@/lib/system-settings";
import { parseSocialFollowRecommendationRules } from "@/lib/social-follow-recommendations";
import { createUserEventNotification } from "@/lib/user-event-notifications";
import { getRegionMajorName } from "@/lib/region-major-name";

const socialListProfileSelect = {
  avatarColor: true,
  avatarImage: true,
  bio: true,
  nickname: true,
  regionId: true,
  major: { select: { name: true, regions: { select: { regionId: true, displayName: true } } } },
  region: { select: { province: true, studySystem: true } }
} satisfies Prisma.StudentProfileSelect;

export type SocialUserSearchResult = Awaited<ReturnType<typeof searchUsersByNickname>>["items"][number];
export type SocialRecommendation = Awaited<ReturnType<typeof listRecommendedFollows>>["items"][number];
export type SocialFollower = Awaited<ReturnType<typeof listFollowers>>["items"][number];
export type SocialFollowing = Awaited<ReturnType<typeof listFollowing>>["items"][number];
export type BlockedUser = Awaited<ReturnType<typeof listBlockedUsers>>["items"][number];

function resolveProfileCoverImage({
  personalImage,
  personalUpdatedAt,
  systemImage,
  systemUpdatedAt
}: {
  personalImage: string;
  personalUpdatedAt: Date | null;
  systemImage: string;
  systemUpdatedAt: Date | null;
}) {
  if (!systemImage) {
    return personalImage;
  }
  if (!personalImage) {
    return systemImage;
  }
  if (!systemUpdatedAt) {
    return personalImage;
  }
  if (!personalUpdatedAt) {
    return systemImage;
  }
  return systemUpdatedAt.getTime() > personalUpdatedAt.getTime() ? systemImage : personalImage;
}

export async function getFollowingIds(userId: string) {
  const follows = await prisma.socialFollow.findMany({
    where: {
      followerId: userId,
      following: {
        role: "student",
        status: "active"
      }
    },
    select: { followingId: true }
  });

  return follows.map((follow) => follow.followingId);
}

export async function getBlockedUserIds(userId: string) {
  const blocks = await prisma.socialBlock.findMany({
    where: { blockerId: userId },
    select: { blockedId: true }
  });

  return blocks.map((block) => block.blockedId);
}

export async function getSocialProfile(viewerId: string, targetId: string) {
  const [target, totalAttempts, postCount, followingCount, followerCount, likedCount, isFollowing, settings] = await Promise.all([
    prisma.user.findFirst({
      where: { id: targetId, role: "student", status: "active" },
      include: {
        studentProfile: {
          include: {
            region: true,
            major: { include: { regions: { select: { regionId: true, displayName: true } } } },
            schoolOption: true
          }
        },
        diamondAccount: true
      }
    }),
    prisma.questionAttempt.count({ where: { userId: targetId } }),
    prisma.buddyPost.count({ where: { authorId: targetId, deletedAt: null } }),
    prisma.socialFollow.count({ where: { followerId: targetId } }),
    prisma.socialFollow.count({ where: { followingId: targetId } }),
    prisma.buddyPostLike.count({
      where: {
        active: true,
        post: {
          authorId: targetId,
          deletedAt: null
        }
      }
    }),
    viewerId === targetId
      ? Promise.resolve(false)
      : prisma.socialFollow.count({ where: { followerId: viewerId, followingId: targetId } }),
    getSystemSettings(["profileHomepageBackgroundImageUrl", "profileHomepageBackgroundUpdatedAt"])
  ]);

  if (!target) {
    throw new BuddyError("SOCIAL_PROFILE_NOT_FOUND", "用户不存在或暂不可访问。", 404);
  }

  const medal = getMedalRule(getMedalLevel(totalAttempts));
  const coverImage = resolveProfileCoverImage({
    personalImage: target.studentProfile?.coverImage || "",
    personalUpdatedAt: target.studentProfile?.coverImageUpdatedAt || null,
    systemImage: settings.profileHomepageBackgroundImageUrl,
    systemUpdatedAt: settings.profileHomepageBackgroundUpdatedAt
  });
  return {
    user: {
      id: target.id,
      username: target.username,
      nickname: target.studentProfile?.nickname || target.username,
      avatarImage: target.studentProfile?.avatarImage || "",
      avatarColor: target.studentProfile?.avatarColor || "green",
      coverImage,
      bio: target.studentProfile?.bio || "",
      gender: target.studentProfile?.gender || null,
      province: target.studentProfile?.region?.province || target.studentProfile?.schoolOption?.province || null,
      studySystem: target.studentProfile?.region?.studySystem || null,
      majorName: getRegionMajorName(target.studentProfile),
      joinedAt: target.createdAt,
      joinedYear: target.createdAt.getFullYear(),
      diamondBalance: target.diamondAccount?.balance || 0,
      medalLevel: medal.level,
      medalLabel: medal.label
    },
    stats: {
      postCount,
      followingCount,
      followerCount,
      likedCount
    },
    relationship: {
      isSelf: viewerId === targetId,
      isFollowing: Boolean(isFollowing)
    }
  };
}

export async function followUser(followerId: string, followingId: string) {
  if (followerId === followingId) {
    throw new BuddyError("SOCIAL_FOLLOW_SELF_NOT_ALLOWED", "不能关注自己。");
  }

  const target = await prisma.user.findFirst({
    where: { id: followingId, role: "student", status: "active", blockedUsers: { none: { blockedId: followerId } }, blockedBy: { none: { blockerId: followerId } } },
    select: { id: true }
  });
  if (!target) {
    throw new BuddyError("SOCIAL_PROFILE_NOT_FOUND", "用户不存在或暂不可关注。", 404);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const follow = await tx.socialFollow.create({
        data: {
          followerId,
          followingId
        }
      });
      const history = await tx.socialFollowNotificationHistory.createMany({
        data: { followerId, followingId },
        skipDuplicates: true
      });
      if (history.count) {
        // Also recognize notices created by the previous version during a rolling update.
        const previousNotice = await tx.userEventNotification.findFirst({
          where: { recipientId: followingId, actorId: followerId, type: "social_followed" },
          select: { id: true }
        });
        if (!previousNotice) {
          await createUserEventNotification(tx, {
            recipientId: followingId,
            actorId: followerId,
            type: "social_followed",
            dedupeKey: `social-follow:${followerId}:${followingId}:first`
          });
        }
      }
      return follow;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return prisma.socialFollow.findUniqueOrThrow({
        where: { followerId_followingId: { followerId, followingId } }
      });
    }
    throw error;
  }
}

export async function unfollowUser(followerId: string, followingId: string) {
  await prisma.socialFollow.deleteMany({
    where: { followerId, followingId }
  });
}

export async function blockUser(blockerId: string, blockedId: string) {
  if (blockerId === blockedId) {
    throw new BuddyError("SOCIAL_BLOCK_SELF_NOT_ALLOWED", "不能屏蔽自己。");
  }

  const target = await prisma.user.findFirst({
    where: { id: blockedId, role: "student", status: "active" },
    select: { id: true }
  });
  if (!target) {
    throw new BuddyError("SOCIAL_PROFILE_NOT_FOUND", "用户不存在或暂不可访问。", 404);
  }

  return prisma.$transaction(async (tx) => {
    const block = await tx.socialBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: {},
      create: { blockerId, blockedId }
    });

    await tx.socialFollow.deleteMany({
      where: {
        OR: [
          { followerId: blockerId, followingId: blockedId },
          { followerId: blockedId, followingId: blockerId }
        ]
      }
    });

    return block;
  });
}

export async function unblockUser(blockerId: string, blockedId: string) {
  await prisma.socialBlock.deleteMany({
    where: { blockerId, blockedId }
  });
}

export async function listFollowers(userId: string) {
  const follows = await prisma.socialFollow.findMany({
    where: {
      followingId: userId,
      follower: {
        role: "student",
        status: "active"
      }
    },
    select: {
      id: true,
      createdAt: true,
      follower: {
        select: {
          id: true,
          username: true,
          studentProfile: { select: socialListProfileSelect },
          followers: {
            where: { followerId: userId },
            select: { id: true }
          }
        }
      }
    },
    orderBy: { createdAt: "desc" }
  });

  return {
    items: follows.map((follow) => ({
      followedAt: follow.createdAt,
      id: follow.follower.id,
      username: follow.follower.username,
      nickname: follow.follower.studentProfile?.nickname || follow.follower.username,
      avatarImage: follow.follower.studentProfile?.avatarImage || "",
      avatarColor: follow.follower.studentProfile?.avatarColor || "green",
      province: follow.follower.studentProfile?.region?.province || null,
      studySystem: follow.follower.studentProfile?.region?.studySystem || null,
      majorName: getRegionMajorName(follow.follower.studentProfile),
      isFollowing: follow.follower.followers.length > 0
    }))
  };
}

export async function listFollowing(userId: string) {
  const follows = await prisma.socialFollow.findMany({
    where: {
      followerId: userId,
      following: {
        role: "student",
        status: "active"
      }
    },
    select: {
      id: true,
      createdAt: true,
      following: {
        select: {
          id: true,
          username: true,
          studentProfile: { select: socialListProfileSelect }
        }
      }
    },
    orderBy: { createdAt: "desc" }
  });

  return {
    items: follows.map((follow) => ({
      followedAt: follow.createdAt,
      id: follow.following.id,
      username: follow.following.username,
      nickname: follow.following.studentProfile?.nickname || follow.following.username,
      avatarImage: follow.following.studentProfile?.avatarImage || "",
      avatarColor: follow.following.studentProfile?.avatarColor || "green",
      province: follow.following.studentProfile?.region?.province || null,
      studySystem: follow.following.studentProfile?.region?.studySystem || null,
      majorName: getRegionMajorName(follow.following.studentProfile)
    }))
  };
}

export async function listBlockedUsers(userId: string) {
  const blocks = await prisma.socialBlock.findMany({
    where: {
      blockerId: userId,
      blocked: {
        role: "student"
      }
    },
    select: {
      id: true,
      createdAt: true,
      blocked: {
        select: {
          id: true,
          username: true,
          studentProfile: { select: socialListProfileSelect }
        }
      }
    },
    orderBy: { createdAt: "desc" }
  });

  return {
    items: blocks.map((block) => ({
      blockedAt: block.createdAt,
      id: block.blocked.id,
      username: block.blocked.username,
      nickname: block.blocked.studentProfile?.nickname || block.blocked.username,
      avatarImage: block.blocked.studentProfile?.avatarImage || "",
      avatarColor: block.blocked.studentProfile?.avatarColor || "green",
      province: block.blocked.studentProfile?.region?.province || null,
      studySystem: block.blocked.studentProfile?.region?.studySystem || null,
      majorName: getRegionMajorName(block.blocked.studentProfile)
    }))
  };
}

export async function searchUsersByNickname(viewerId: string, query: string, input?: { limit?: number }) {
  const keyword = query.trim();
  const limit = Math.max(1, Math.min(input?.limit || 12, 30));
  if (!keyword) {
    return { items: [] };
  }
  const blockedIds = await getBlockedUserIds(viewerId);

  const users = await prisma.user.findMany({
    where: {
      id: { notIn: [viewerId, ...blockedIds] },
      role: "student",
      status: "active",
      blockedUsers: { none: { blockedId: viewerId } },
      studentProfile: {
        is: {
          nickname: {
            contains: keyword,
            mode: "insensitive"
          }
        }
      }
    },
    select: {
      id: true,
      username: true,
      studentProfile: { select: socialListProfileSelect },
      followers: {
        where: { followerId: viewerId },
        select: { id: true }
      },
      _count: {
        select: {
          followers: true,
          following: true
        }
      }
    },
    orderBy: { createdAt: "desc" },
    take: limit
  });

  return {
    items: users.map((user) => ({
      id: user.id,
      username: user.username,
      nickname: user.studentProfile?.nickname || user.username,
      avatarImage: user.studentProfile?.avatarImage || "",
      avatarColor: user.studentProfile?.avatarColor || "green",
      bio: user.studentProfile?.bio || "",
      province: user.studentProfile?.region?.province || null,
      studySystem: user.studentProfile?.region?.studySystem || null,
      majorName: getRegionMajorName(user.studentProfile),
      isFollowing: user.followers.length > 0,
      followerCount: user._count.followers,
      followingCount: user._count.following
    }))
  };
}

export async function listRecommendedFollows(viewerId: string, input?: { limit?: number }) {
  const limit = Math.max(1, Math.min(input?.limit || 5, 10));
  const [viewer, followingIds, blockedIds, settings] = await Promise.all([
    prisma.user.findUnique({
      where: { id: viewerId },
      select: { studentProfile: { select: { majorId: true, region: { select: { province: true, studySystem: true } } } } }
    }),
    getFollowingIds(viewerId),
    getBlockedUserIds(viewerId),
    prisma.systemSetting.findUnique({
      where: { id: "default" }, select: { buddyFollowRecommendations: true }
    })
  ]);
  const profile = viewer?.studentProfile;
  const rules = parseSocialFollowRecommendationRules(settings?.buddyFollowRecommendations);
  const eligibleRules = rules.filter((rule) =>
    (!rule.province || rule.province === profile?.region?.province) &&
    (!rule.studySystem || rule.studySystem === profile?.region?.studySystem) &&
    (!rule.majorId || rule.majorId === profile?.majorId)
  );
  const excludedIds = new Set([viewerId, ...followingIds, ...blockedIds]);
  const manualIds = Array.from(new Set(eligibleRules.map((rule) => rule.targetUserId).filter((id) => !excludedIds.has(id))));

  const recommendationSelect = {
    id: true,
    username: true,
    createdAt: true,
    diamondAccount: { select: { balance: true } },
    studentProfile: { select: socialListProfileSelect },
    _count: { select: { followers: true, following: true } }
  } satisfies Prisma.UserSelect;

  const manualUsers = manualIds.length
    ? await prisma.user.findMany({
        where: {
          id: { in: manualIds }, role: "student", status: "active",
          blockedUsers: { none: { blockedId: viewerId } }
        },
        select: recommendationSelect
      })
    : [];
  const manualById = new Map(manualUsers.map((user) => [user.id, user]));
  const orderedManualUsers = manualIds.flatMap((id) => {
    const user = manualById.get(id);
    return user ? [user] : [];
  });
  const remaining = Math.max(0, limit - orderedManualUsers.length);
  const hasCompleteProfile = Boolean(profile?.majorId && profile.region?.province && profile.region.studySystem);
  const automaticUsers = remaining > 0 && hasCompleteProfile
    ? await prisma.user.findMany({
        where: {
          id: { notIn: [viewerId, ...followingIds, ...blockedIds, ...orderedManualUsers.map((user) => user.id)] },
          role: "student",
          status: "active",
          blockedUsers: { none: { blockedId: viewerId } },
          studentProfile: {
            is: {
              majorId: profile!.majorId!,
              region: { is: { province: profile!.region!.province, studySystem: profile!.region!.studySystem } }
            }
          }
        },
        select: recommendationSelect,
        orderBy: { createdAt: "desc" },
        take: 100
      })
    : [];
  const sortedAutomaticUsers = automaticUsers
    .sort((left, right) => {
      const balanceDelta = (right.diamondAccount?.balance || 0) - (left.diamondAccount?.balance || 0);
      if (balanceDelta !== 0) return balanceDelta;
      return right.createdAt.getTime() - left.createdAt.getTime();
    })
    .slice(0, remaining);

  return {
    items: [...orderedManualUsers, ...sortedAutomaticUsers].slice(0, limit).map((user) => ({
      id: user.id,
      username: user.username,
      nickname: user.studentProfile?.nickname || user.username,
      avatarImage: user.studentProfile?.avatarImage || "",
      avatarColor: user.studentProfile?.avatarColor || "green",
      province: user.studentProfile?.region?.province || null,
      studySystem: user.studentProfile?.region?.studySystem || null,
      majorName: getRegionMajorName(user.studentProfile),
      diamondBalance: user.diamondAccount?.balance || 0,
      followerCount: user._count.followers,
      followingCount: user._count.following
    }))
  };
}
