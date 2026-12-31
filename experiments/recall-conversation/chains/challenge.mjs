// Independently composed after plan() was fixed, without inspecting its grammar.
// Each depth includes the final lookup.
export const questions=[
  ["What city does Mira's closest friend live in?",2,"city"],
  ["Where is the friend of Mira's friend based?",3,"city"],
  ["What does Mira's friend's friend do for work?",3,"job"],
  ["Can you tell me the occupation of Mira's friend?",2,"job"],
  ["Which instrument does the friend of Mira's friend play?",3,"instrument"],
  ["What does Mira's friend's friend's friend play?",4,"instrument"],
  ["What does Mira's friend do in their spare time?",2,"hobby"],
  ["What's the hobby of Mira's friend's friend's friend?",4,"hobby"],
  ["What pet does Mira's friend's friend have?",3,"pet"],
  ["Can you tell me about the pet of Mira's friend?",2,"pet"],
  ["Who is the friend of Mira's friend?",2,"friend"],
  ["What's the name of Mira's friend's friend's friend's friend?",4,"friend"]
];
// A different contributor supplied these after the first test. Exact
// repeats of earlier prompts are removed by the benchmark before scoring.
export const fresh=[
  ["Which city is Mira’s friend based in?",2,"city"],
  ["Where does the friend of Mira’s friend live?",3,"city"],
  ["What sort of pet does Mira’s friend have?",2,"pet"],
  ["Which pet belongs to the friend of Mira’s friend?",3,"pet"],
  ["What does the friend of Mira’s friend do for work?",3,"job"],
  ["Tell me the occupation of Mira’s friend’s friend’s friend.",4,"job"],
  ["What does Mira’s friend do in their spare time?",2,"hobby"],
  ["What is the hobby of the friend of Mira’s friend’s friend?",4,"hobby"],
  ["What does the friend of Mira play?",2,"instrument"],
  ["Which musical instrument does Mira’s friend’s friend play?",3,"instrument"],
  ["Who is Mira’s friend friends with?",2,"friend"],
  ["Can you name the friend of Mira’s friend’s friend?",4,"friend"]
];
