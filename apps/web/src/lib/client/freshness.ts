let savedAt=0,receivedAt=0;
/** Something was saved on the server. */
export const noteSaved=(at=performance.now())=>{savedAt=at;};
/** The page received its data from the server. */
export const noteReceived=(at=performance.now())=>{receivedAt=at;};
/** Something was saved after the page last received its data: the reload that shows it is still on its way. */
export const awaitingData=()=>savedAt>receivedAt;
