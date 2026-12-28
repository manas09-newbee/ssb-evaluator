import apiClient from "../../../utils/apiClient";

/**
 * Fetch candidate rankings for the given tab and period.
 * @param {"overall"|"oir"|"ppdt"|"streak"} tab
 * @param {"all"|"week"} period
 */
export async function getLeaderboard(tab = "overall", period = "all") {
  const res = await apiClient.get("/api/leaderboard", {
    params: { tab, period },
  });
  return res.data;
}
