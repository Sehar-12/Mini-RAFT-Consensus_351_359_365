const state = {
  state: "follower", // follower | candidate | leader
  currentTerm: 0,
  votedFor: null,
  leaderId: null,

  electionTimer: null,
  heartbeatTimer: null,

  votesReceived: 0,
};

module.exports = state;