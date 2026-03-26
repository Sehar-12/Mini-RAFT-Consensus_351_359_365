let log = [];
let commitIndex = -1;

function appendEntry(entry) {
  log.push(entry);
}

function getLog() {
  return log;
}

function getLastIndex() {
  return log.length - 1;
}

function setCommitIndex(index) {
  commitIndex = index;
}

function getCommitIndex() {
  return commitIndex;
}

function getEntriesFrom(index) {
  return log.slice(index);
}

module.exports = {
  appendEntry,
  getLog,
  getLastIndex,
  setCommitIndex,
  getCommitIndex,
  getEntriesFrom
};