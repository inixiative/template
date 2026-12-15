declare function checkInput(): unknown;

export const run = (): void => {
  const error = checkInput();
  if (error) throw error;
};
