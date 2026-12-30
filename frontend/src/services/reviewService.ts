import { supabase } from '../lib/supabase';
import type { Review, UserRatingSummary } from '../types/database';
import { notificationService } from './notificationService';

export interface SubmitReviewInput {
  revieweeId: string;
  sessionId?: string | null;
  exchangeRequestId?: string | null;
  rating: number;
  comment: string;
}

export const reviewService = {
  async listAllReviews(): Promise<Review[]> {
    const { data, error } = await supabase
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) throw error;
    return (data ?? []) as Review[];
  },

  computeRatingsByUser(reviews: Review[]): Record<string, UserRatingSummary> {
    const buckets: Record<string, { sum: number; count: number }> = {};
    for (const r of reviews) {
      if (!buckets[r.reviewee_id]) {
        buckets[r.reviewee_id] = { sum: 0, count: 0 };
      }
      buckets[r.reviewee_id].sum += r.rating;
      buckets[r.reviewee_id].count += 1;
    }

    const result: Record<string, UserRatingSummary> = {};
    for (const [userId, { sum, count }] of Object.entries(buckets)) {
      result[userId] = {
        averageRating: Number((sum / count).toFixed(1)),
        reviewCount: count,
      };
    }
    return result;
  },

  async submitReview(reviewerId: string, reviewerName: string, input: SubmitReviewInput): Promise<Review> {
    if (input.revieweeId === reviewerId) {
      throw new Error('You cannot review yourself.');
    }
    if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
      throw new Error('Please choose a rating between 1 and 5 stars.');
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        reviewer_id: reviewerId,
        reviewee_id: input.revieweeId,
        session_id: input.sessionId ?? null,
        exchange_request_id: input.exchangeRequestId ?? null,
        rating: input.rating,
        comment: input.comment.trim().slice(0, 1500),
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error('You have already submitted a review for this session.');
      }
      throw error;
    }

    await notificationService.createNotification({
      userId: input.revieweeId,
      type: 'review',
      title: `New ${input.rating}-star review`,
      body: `${reviewerName} left feedback on your session.`,
      link: '/profile',
    });

    return data as Review;
  },
};
