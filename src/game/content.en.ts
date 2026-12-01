/**
 * English content: islands, decision scenarios, quizzes, badges, boss lines, teacher tips,
 * owl tips, nicknames and world names. Same ids and same shape as content.ar.ts, which
 * tests/content.test.ts enforces.
 */
import type { Badge, Boss, ChallengeMessage, Decision, IslandSpec, Option, Question, ThemeNames } from './content'

const d = (id: string, title: string, setup: string, question: string, options: Option[], tip: string): Decision => ({
  id, title, setup, question, options, tip,
})
const q = (question: string, options: Option[]): Question => ({ q: question, options })
const right = (text: string, feedback: string): Option => ({ text, correct: true, feedback })
const wrong = (text: string, feedback: string): Option => ({ text, correct: false, feedback })

export const ISLANDS: IslandSpec[] = [
  {
    id: 'mail',
    name: 'Mail Bay',
    topic: 'Phishing',
    emoji: '✉️',
    color: '#ff8a7a',
    accent: '#ffd35c',
    ground: '#8fd98a',
    blurb: 'Strange messages are trying to steal your details. Learn the warning signs before you tap.',
    x: 0, z: -46, top: 2, r: 11,
    summary: 'Phishing: messages and links that pretend to come from someone you trust so they can get your details. The signs: urgency and scare tactics, a wrong address, a request for your data, and a link you were not expecting.',
    decisions: [
      d('mail-1', 'An email from the bank?', 'A message arrives: "Your NEXO Islands bank account will close in one hour! Tap here now to confirm your details."', 'What do you do?', [
        right('Open the bank site myself and check', 'Nice! Safety is going to the source yourself instead of tapping a link inside the message.'),
        wrong('Tap the link quickly', 'That is exactly what the scammer wants: you rushing before you think.'),
        wrong('Reply and send the account number', 'Never! A real bank never asks for your details in a message.'),
      ], 'Any message that scares you or rushes you = stop and think.'),
      d('mail-2', 'A gift from Mazen?', 'Your friend Mazen sends: "Congrats! You won a free Game Star, tap this link fast!"', 'What is the smartest move?', [
        right('Ask him another way before I tap', 'Right! Your friend\'s account may have been taken over, so check with him first.'),
        wrong('Tap it because Mazen is my friend', 'Scammers use your friends\' names to win your trust.'),
        wrong('Send the link to all my friends', 'That spreads the problem instead of stopping it.'),
      ], 'Even when it comes from a friend: ask first.'),
      d('mail-3', 'Gems for your password', 'Someone in the game writes: "Send me your password and I will give you 1000 gems!"', 'What do you do?', [
        right('Refuse, report them and tell an adult', 'Hero! Your password is yours, and reporting protects other players too.'),
        wrong('Send just half the password', 'Even half a password is too much! A password is never shared.'),
        wrong('Send the password for the gems', 'Not even a million gems are worth your account.'),
      ], 'Nobody needs your password but you.'),
      d('mail-4', 'A message from school', "A message arrives from a number that says it is your school: \"You must confirm your parent's details through this link before tomorrow, or your name is removed from the lists.\"", 'What do you do?', [
        right('Call the school on the number we have at home and check', 'Right! The official number is what reassures you, not a link inside a strange message.'),
        wrong('Tap the link fast so my name is not removed', 'The fear in the message is the weapon. The scammer wants you to rush.'),
        wrong("Send my parents' details to the number", "Those are your family's details, and nobody takes them in a message."),
      ], "Any message that asks for your family's details = ask them first."),
    ],
    bonus: q('A site has a padlock and https. Does that mean it is honest and not a scam?', [
      right('No. The padlock only means the connection is encrypted, not that the owner is honest', 'Exactly! Scammers get certificates and use https too. The padlock protects the road, not who walks on it.'),
      wrong('Yes, the padlock is proof enough', 'The padlock confirms the connection is encrypted, not that the site itself is honest.'),
      wrong('Yes, if the name in the logo is spelled right', 'The logo and the name are the easiest things to copy.'),
    ]),
    quiz: [
      q('What is the clearest danger sign in a message that says: "Your account closes in one hour if you do not tap here"?', [
        right('The rush and the scare', 'Exactly! Scaring you and rushing you are a scammer\'s oldest tricks.'),
        wrong('The message is long', 'Length is not a sign. Focus on what the message asks for.'),
        wrong('The colour of the text', 'Colour has nothing to do with it. Ask yourself: is it rushing me?'),
      ]),
      q('Which of these is the real address of the "Game Star" store?', [
        right('gamestar.com', 'Right! A simple address, spelled correctly, with no extra words.'),
        wrong('gamestar-free-gifts.com', 'Extra words like free and gifts are a well-known trick.'),
        wrong('gamestarr.com', 'There is an extra r! Scammers love that move.'),
      ]),
      q('You tapped a suspicious link by mistake and it asks for your details. What now?', [
        right('Close the page and tell an adult right away', 'Right! The sooner you say it, the easier it is to fix.'),
        wrong('Hide it so nobody gets upset', 'Hiding it lets the problem grow. Being brave means saying it fast.'),
        wrong('Finish and enter my details', 'That hands the scammer what they came for.'),
      ]),
      q('A message has a smart logo and nice colours. Does that mean it is real?', [
        right('No, a logo is easy to copy', 'Right! The real signs are the address, the content and the request.'),
        wrong('Yes, the logo is proof enough', 'A logo is the easiest thing for a scammer to copy.'),
        wrong('Yes, if the colours look good', 'Looking good is not proof of safety.'),
      ]),
      q('What is the NEXO heroes\' golden rule?', [
        right('Wait, think, ask', 'That is it! Keep it in your pocket always.'),
        wrong('Tap fast before the offer ends', 'That is exactly what Haku wants!'),
        wrong('Trust any message with a logo', 'A logo is easy to copy. The real signs matter more.'),
      ]),
    ],
  },
  {
    id: 'locks',
    name: 'Password Castle',
    topic: 'Passwords and two-step verification',
    emoji: '🔐',
    color: '#ffc44d',
    accent: '#38c6b0',
    ground: '#9fd6e8',
    blurb: 'A strong password is like a castle, with a second key in your pocket. Here you learn to lock your account properly.',
    x: 46, z: -14, top: 4, r: 11,
    summary: 'Passwords: a long phrase that is easy for you and hard for anyone else, different for every account, and with two-step verification the account stays protected even if the password leaks.',
    decisions: [
      d('locks-1', 'A weak password', 'Your account password is "123456" and anyone could guess it.', 'What is your first step?', [
        right('Change it to a long phrase with letters, numbers and symbols', 'Great! A strong password is long and different, like "bean-sandwich-77!".'),
        wrong('Keep it because it is easy to remember', 'Easy for you is easy for a scammer too.'),
        wrong('Add one more digit', '"1234567" is still very weak.'),
      ], 'Length matters more than clever tricks.'),
      d('locks-2', 'A friend asks for your password', 'Your friend says: "Send me your account password so I can play for a while."', 'What do you do?', [
        right('Say no and suggest we play together instead', 'Right! Nobody needs your password, not even your closest friend.'),
        wrong('Send it, he is my friend', 'Friendship is not a reason. The account is your responsibility.'),
        wrong('Send it and change it later', 'Damage can happen before you change it.'),
      ], 'A password is like your toothbrush: you do not share it.'),
      d('locks-3', 'The verification code', 'Someone calls and says: "I am from support, send me the verification code that just reached your phone."', 'What do you do?', [
        right('Refuse and report it, real support never asks for a code', 'Right! That code is the key to your account and nobody else should have it.'),
        wrong('Send it so they can help me', 'That is the classic way accounts get stolen.'),
        wrong('Send it only if the number looks official', 'Numbers are easy to fake.'),
      ], 'Verification codes are secrets, like passwords.'),
      d('locks-4', "Your account on a friend's phone", 'Your friend says: "Sign into your account on my phone so we can play together", and you closed the app without signing out.', 'What do you do?', [
        right('Open it, sign out, and sign in again without saving the password', 'Right! Any device that is not yours: sign in and sign out, never save.'),
        wrong('Leave it signed in so we can play again', 'Your account stays open on a phone that is not yours.'),
        wrong('Send him the password so he can open it', 'A password is never shared, not even with your best friend.'),
      ], 'Any device that is not yours: sign in and sign out.'),
    ],
    bonus: q('A site tells you your email showed up in a data leak. What is the smartest step?', [
      right('Change that site password, change any other account with the same password, and turn on two-step verification', 'Great! A password that leaked once leaks again if you leave it.'),
      wrong('Change my email address and keep the password', 'The email is not the problem. The password being known is the problem.'),
      wrong('Wait until something strange happens', 'Waiting gives whoever took it time to try.'),
    ]),
    quiz: [
      q('Which password is stronger?', [
        right('bean-sandwich-with-lemon-77!', 'Right! A long phrase that is easy for you and hard for anyone else.'),
        wrong('Mohamed2015', 'It holds a name and a year, and that is easy to guess.'),
        wrong('password', 'One of the most common weak passwords in the world.'),
      ]),
      q('What does two-step verification mean?', [
        right('One more step at sign-in, like a code on your phone', 'Exactly! Even if someone knows the password, they still need that second step.'),
        wrong('Typing the password twice', 'That only confirms you typed it, it adds no protection.'),
        wrong('Changing your password every day', 'Useful, but that is not two-step verification.'),
      ]),
      q('You use the same password everywhere. What is the risk?', [
        right('If one account is stolen, every account is at risk', 'Right! Every account needs its own password.'),
        wrong('No risk, it is easier to remember', 'That ease can cost you every account at once.'),
        wrong('The websites will not mind', 'The websites are not the problem, the scammer is.'),
      ]),
      q('Where do you keep your passwords?', [
        right('In a password manager or a safe place', 'Well done! A password manager creates and stores strong passwords.'),
        wrong('On a note stuck to the screen', 'Anyone who sees it takes your accounts.'),
        wrong('In a chat with myself', 'Chats can open on other devices.'),
      ]),
      q('You find out someone got into your account. First thing?', [
        right('Change the password right away and tell an adult', 'Right! And change any other account that used the same password.'),
        wrong('Wait and see what happens', 'Time makes the damage worse.'),
        wrong('Delete the app', 'Deleting the app does not protect the account.'),
      ]),
    ],
  },
  {
    id: 'privacy',
    name: 'Secret Oasis',
    topic: 'Personal information and sharing',
    emoji: '🌸',
    color: '#b58cff',
    accent: '#ffd35c',
    ground: '#a9e6a0',
    blurb: 'Not everything about you belongs online. Plant your boundaries and choose what gets shared and what stays a secret.',
    x: 28, z: 38, top: 3, r: 11,
    summary: 'Privacy: personal information like your full name, address, school, photos and location is nobody else\'s business. Check your privacy settings and ask before posting photos of other people.',
    decisions: [
      d('privacy-1', 'A game that asks a lot', 'A new game wants your full name, your home address and your school so you can "win prizes".', 'What do you do?', [
        right('Give it a secret nickname only and skip the rest', 'Right! A nickname is enough, and real details are not required to play.'),
        wrong('Type everything to win the prizes', 'No prize is worth your address and your school.'),
        wrong('Type an address that is only nearby', 'Even "nearby" leads to where you are.'),
      ], 'The secret nickname is your friend in the game.'),
      d('privacy-2', 'A photo with a friend', 'You have a great photo with your friend and want to post it.', 'What is the right move?', [
        right('Ask them first before I post', 'Great! The photo has someone else in it, and their opinion matters.'),
        wrong('Post it, they will not mind', 'They might mind, or something in it might not be for everyone.'),
        wrong('Post it and tag everyone', 'Tagging reveals other people\'s names without their permission.'),
      ], 'Ask before posting photos of other people.'),
      d('privacy-3', 'A stranger asks about your school', 'A stranger account comments on your photos and asks: "Which school do you go to?"', 'What do you do?', [
        right('Block the account and tell an adult', 'Right! A stranger has no reason to know your school.'),
        wrong('Reply with the school name', 'That is a risk to your privacy and your safety.'),
        wrong('Leave the comments as they are', 'Staying quiet is not protection.'),
      ], 'Your details are your location and your safety.'),
      d('privacy-4', 'A photo outside school', 'A nice photo by the school gate, with the school name and the street sign clearly in it, and you want to post it.', 'What do you do?', [
        right('Cover the school name and the street sign, then post it', 'Right! Cover anything that says where you are, then post freely.'),
        wrong('Post it as it is, it looks great', 'A great photo can tell a stranger where you are every day.'),
        wrong('Post it and write the school name in the caption', 'Now you wrote the address yourself.'),
      ], 'Anything in the photo that says where you are = cover it.'),
    ],
    bonus: q('A game asks for camera, microphone and location to "add a filter". What do you do?', [
      right('Refuse the permissions it does not need and allow only what it does', 'Right! A filter needs the camera, not your location and microphone.'),
      wrong('Allow everything so the filter works', 'Extra permissions open a door nobody needs open.'),
      wrong('Allow everything and delete the game later', 'The data is already out before you delete it.'),
    ]),
    quiz: [
      q('Which detail is safe to share in an online game?', [
        right('A secret nickname like "NEXO Falcon"', 'Right! A nickname does not reveal who you are.'),
        wrong('Your school name', 'That points to roughly where you are.'),
        wrong('Your home number', 'That is a direct risk.'),
      ]),
      q('A stranger asks you to "share your live location". What do you do?', [
        right('Say no and tell an adult', 'Right! Sharing your location with a stranger is very dangerous.'),
        wrong('Share it if they seem nice', 'You cannot know their intent from what they say.'),
        wrong('Share it for just a minute', 'A minute is enough for them to know where you are.'),
      ]),
      q('Photos you put online can stay there for a long time.', [
        right('True, so I should think before posting', 'Exactly! Think before posting, because deleting is not guaranteed.'),
        wrong('False, they disappear on their own', 'Photos get copied and saved.'),
        wrong('False, only my friends can see them', 'They can spread beyond your friends.'),
      ]),
      q('Your account privacy settings:', [
        right('I check them now and then', 'Right! Updates sometimes change your settings.'),
        wrong('They do not matter', 'They decide who sees your information.'),
        wrong('I keep everything public', 'That exposes your details to everyone.'),
      ]),
      q('Someone asks you for personal photos. What do you do?', [
        right('Say no and tell an adult right away', 'Right! Report the account too.'),
        wrong('Send a small photo', 'Any personal photo puts you at risk.'),
        wrong('Send it even though I am uncomfortable', 'You never have to do something you are not comfortable with.'),
      ]),
    ],
  },
  {
    id: 'friends',
    name: 'Kindness Square',
    topic: 'Cyberbullying and kindness',
    emoji: '🤝',
    color: '#5ed6a8',
    accent: '#ffb020',
    ground: '#ffd98a',
    blurb: 'Words online hurt like words in person. Here you learn to stand up, protect yourself and protect your friends.',
    x: -28, z: 38, top: 3, r: 11,
    summary: 'Cyberbullying: repeated cruelty through messages or comments. The right move: keep the evidence, block and report, talk to an adult you trust, and support whoever is being bullied.',
    decisions: [
      d('friends-1', 'Your friend is being hurt', 'In the class group, some people make fun of your friend Mazen every day.', 'What do you do?', [
        right('Stand up for him and tell an adult', 'Hero! Support and reporting stop bullying.'),
        wrong('Laugh along so they do not turn on me', 'Staying quiet encourages them.'),
        wrong('Answer them with insults', 'That makes the problem bigger.'),
      ], 'Be the friend who shows up.'),
      d('friends-2', 'You are upset with a friend', 'Your friend said something in the game that upset you.', 'Best move?', [
        right('Talk to them calmly, one to one', 'Right! Calm words fix more than harsh ones.'),
        wrong('Write a post making fun of them', 'That is bullying in front of everyone.'),
        wrong('Tell everyone about it', 'That widens the problem.'),
      ], 'Talk instead of attacking.'),
      d('friends-3', 'Someone is picking on you', 'Someone sends you nasty messages every day in the game.', 'What do you do?', [
        right('Block, report and talk to an adult', 'Right! You are in the right, and you deserve support.'),
        wrong('Stay quiet and put up with it', 'Silence is not a fix.'),
        wrong('Answer in the same style', 'Answering with anger makes it bigger.'),
      ], 'Blocking and reporting is your right.'),
      d('friends-4', 'An embarrassing video in the group', 'Someone posted an embarrassing video of a classmate, and the whole group is laughing and commenting.', 'What do you do?', [
        right('Say it is not funny, report it, and stand with the person in the video', 'Hero! Standing with the person who is hurting matters more than anything you say.'),
        wrong('Laugh along so I am not the odd one out', 'Laughing at someone who is hurting is not a joke, it cuts.'),
        wrong('Share the video', 'Now you spread the harm yourself.'),
      ], 'If the joke hurts someone, it is not a joke.'),
    ],
    bonus: q('Someone is picking on you and you want evidence so you can report it. Best move?', [
      right('Screenshot the messages and save them before I block and report', 'Right! Evidence is what makes a report count.'),
      wrong('Delete the messages fast so I do not have to see them', 'That throws away the evidence that protects you.'),
      wrong('Answer with insults so they know I am not weak', 'Answering with anger gives them what they want.'),
    ]),
    quiz: [
      q('What is cyberbullying?', [
        right('Repeated cruelty to someone through messages or comments', 'Right! Repetition and cruelty are the key.'),
        wrong('One argument between friends', 'An ordinary disagreement is not bullying.'),
        wrong('A comment you do not like', 'A difference of opinion is not bullying.'),
      ]),
      q('Someone keeps mocking you. What do you do?', [
        right('Block, report and tell an adult', 'Right! And do not keep it to yourself.'),
        wrong('Answer with the same words', 'That gives it more energy.'),
        wrong('Delete the game and leave my friends', 'Why give up something you love because of one person who is wrong?'),
      ]),
      q('Your friend says someone is threatening them. What do you do?', [
        right('Listen and encourage them to tell an adult', 'Right! Support first, then the protective steps.'),
        wrong('Tell them not to make a big deal of it', 'That leaves them feeling alone.'),
        wrong('Confront the bully myself', 'That can put you in danger too.'),
      ]),
      q('Kind words online:', [
        right('Have the same effect as kind words in person', 'Right! One good word makes a real difference.'),
        wrong('Do not matter since we cannot see each other', 'Feelings do not need us to be in the same room.'),
        wrong('Are never read', 'Every word lands.'),
      ]),
      q('If you got it wrong with a friend online:', [
        right('Apologise and make it right', 'Right! Apologising is strength, not weakness.'),
        wrong('Carry on so it does not look like I was wrong', 'Apologising keeps the friendship.'),
        wrong('Delete the message and pretend I did not see it', 'Deleting does not erase the trace.'),
      ]),
    ],
  },
  {
    id: 'lab',
    name: 'Update Workshop',
    topic: 'Links, updates and backups',
    emoji: '🧪',
    color: '#9be36a',
    accent: '#4b4a6b',
    ground: '#b8d8c8',
    blurb: 'A device needs care like anything else: updates, backups, and caution around strange links.',
    x: -46, z: -14, top: 4, r: 11,
    summary: 'Device safety: get software from the official source, install system updates, back up your files, and stay away from strange shortened links.',
    decisions: [
      d('lab-1', 'A strange free app', 'You find a "free hacker" app on a strange site and it asks for permission to everything.', 'What do you do?', [
        right('Do not install it, look for an official alternative', 'Right! Asking for everything is a danger sign.'),
        wrong('Install it because it is free', 'Free can cost you your device and your data.'),
        wrong('Install it and turn the permissions off later', 'It can take what it wants before you do.'),
      ], 'Official source first.'),
      d('lab-2', 'A system update', 'A notice appears: "A new security update is ready to install."', 'What do you do?', [
        right('Install it as soon as I can', 'Right! Updates close the holes scammers already know about.'),
        wrong('Put it off until I feel like it', 'Every day you wait is an open hole.'),
        wrong('Turn updates off for good', 'That leaves your device weaker.'),
      ], 'Keep your device updated.'),
      d('lab-3', 'A backup', 'You have important photos and projects on your device.', 'What is the safest step?', [
        right('Keep a backup in two places', 'Great! A backup saves you when the device fails.'),
        wrong('Leave them only on the device', 'If the device dies, everything goes.'),
        wrong('Upload them to a public group', 'That exposes your files to everyone.'),
      ], 'Two copies beat no copies.'),
      d('lab-5', 'Free Wi-Fi', 'The cafe has free Wi-Fi, and the moment you joined it asked you to install a "profile" to get online.', 'What do you do?', [
        right('Say no and use my phone data', 'Right! Wi-Fi that asks you to install something takes more than your internet.'),
        wrong('Install the profile so the internet works', 'That profile can read everything on your device.'),
        wrong('Look for the same network under another name', 'Same network, same risk.'),
      ], 'Free Wi-Fi that asks you to install something = a danger sign.'),
    ],
    bonus: q('An update asks you to switch off your antivirus before installing. What do you do?', [
      right('Refuse. A real update never asks you to switch off protection', 'Right! The request itself is a danger sign.'),
      wrong('Switch it off and finish the install to get it done', 'That opens the door for harmful software.'),
      wrong('Switch it off for a moment and turn it back after', 'In that moment it does what it wants.'),
    ]),
    quiz: [
      q('What is a sign that a link is suspicious?', [
        right('A strange short address that asks for details', 'Right! Shortening hides where it really goes.'),
        wrong('It is blue', 'Colour is not a sign.'),
        wrong('It is written in English', 'Language is not a sign.'),
      ]),
      q('System updates:', [
        right('Matter because they close security holes', 'Right! Make it a habit.'),
        wrong('Slow the device down, so they do not matter', 'Sometimes they even speed it up.'),
        wrong('Are only needed once a year', 'Updates come out all the time.'),
      ]),
      q('Where do you get software?', [
        right('From the official site or the official store', 'Right! That lowers the risk of harmful software.'),
        wrong('From the first link in a search', 'It might be a fake ad.'),
        wrong('From a group that shares files', 'Nothing guarantees those files are safe.'),
      ]),
      q('When does a backup help you?', [
        right('When the device breaks or files get lost', 'Right! It brings your files back fast.'),
        wrong('When the internet goes down', 'Not related.'),
        wrong('When you start a new game', 'Not related.'),
      ]),
      q('Your device got slow and windows open by themselves. What do you do?', [
        right('Tell an adult and get the device checked', 'Right! Something harmful may be on it.'),
        wrong('Carry on as normal', 'The problem can grow.'),
        wrong('Download a cleaner from a random link', 'That can make it worse.'),
      ]),
    ],
  },
  {
    id: 'strangers',
    name: 'New Friends Garden',
    topic: 'Strangers online, and telling a grown-up',
    emoji: '🌱',
    color: '#7fd4a8',
    accent: '#ffe066',
    ground: '#b8e6a0',
    blurb: 'A stranger is trying to become your friend too fast. Learn the warning signs, and how to tell a grown-up you trust.',
    x: 34, z: -47, top: 3, r: 11,
    summary: 'Strangers online: someone earns your trust with kind words, then asks for your details or a photo, and tells you to keep it secret. The clearest sign is that they want you away from your family. The right move is to tell a grown-up you trust, and it is never your fault.',
    decisions: [
      d('strangers-1', 'A new friend asks about your school', 'Someone in the game chat writes: "You seem so cool! Which school do you go to?"', 'What do you do?', [
        right('I do not tell them, and I stop talking to them', 'Right! Your school, your age and where you are do not go to someone you met online.'),
        wrong('I tell them so we can be friends', 'Friendship online does not need your details. Someone who asks about your location that fast wants something else.'),
        wrong('I ask them first, then decide', 'What they say proves nothing. Kind words are not proof that someone is safe.'),
      ], 'Your private details are not the price of friendship.'),
      d('strangers-2', 'They ask for a photo', 'The same person now messages you every day, then writes: "Send me your photo, I am being real with you."', 'What do you do?', [
        right('I send nothing and tell a grown-up at home', 'Right! Any photo of you stays online forever, and someone can use it to upset you.'),
        wrong('I send an ordinary photo, it is fine', 'An ordinary photo shows where you are and what you wear, and you cannot take it back once it spreads.'),
        wrong('I send a photo of my friend instead', 'That harms your friend without asking, and the problem is still there.'),
      ], 'No photo is worth your safety.'),
      d('strangers-3', 'Let us meet, and tell nobody', 'They write: "Meet me after school, and do not tell your parents so they do not worry."', 'What do you do?', [
        right('I stop the chat and tell a grown-up right away', 'Right! Someone who asks you to hide from your family is the danger.'),
        wrong('I go and see who they are', 'You never meet someone you know only from the internet, however kind they sound.'),
        wrong('I agree but do not go', 'Agreeing keeps them talking and pushing. You can end the chat now.'),
      ], 'Anyone who says hide it from your family is a warning sign.'),
      d('strangers-4', 'I am the only one who gets you', 'They write: "Your family does not understand you, only I do. Do not talk to them about us."', 'What do you do?', [
        right('I tell a grown-up at home and drop this chat', 'Right! Someone who pulls you away from the people who love you is not a friend, however warm they sound.'),
        wrong('I believe them and keep away from my family', 'That is exactly their goal: to leave you alone with them.'),
        wrong('I keep listening and say nothing', 'Staying quiet lets it grow in your head. Tell a grown-up.'),
      ], 'Someone who isolates you is not a friend.'),
    ],
    bonus: q('An online friend says: "Let us move this chat to another app outside the game, it is faster." What do you do?', [
      right('I do not move, and I tell a grown-up', 'Right! Moving the chat elsewhere means they want to be out of sight of any grown-up.'),
      wrong('I move, it is easier, and I will not send photos', 'Another app has no one watching and no grown-up who can see what happens.'),
      wrong('I move but tell nobody', 'That is exactly what they want: nobody knows.'),
    ]),
    quiz: [
      q('Which of these must you never share with someone you met online?', [
        right('Your school and your address', 'Right! Those tell someone where you are, and where you are is private.'),
        wrong('Your nickname in the game', 'A nickname is fine; it does not say where you are.'),
        wrong('Your favourite colour', 'That is a safe and friendly thing to share.'),
      ]),
      q('Someone writes: "Do not tell anyone, this is our secret." What does that mean?', [
        right('It is a warning sign, and I tell a grown-up', 'Exactly! A secret with a stranger is the clearest warning sign.'),
        wrong('It means they trust me', 'Trust does not start with a secret.'),
        wrong('It means we are friends now', 'Real friendship never needs you to hide things from your family.'),
      ]),
      q('Someone online keeps asking for your photo. Best answer?', [
        right('I send nothing and tell a grown-up', 'Right! You can also block and report them.'),
        wrong('I send a blurry photo', 'Any photo opens the door to bigger requests.'),
        wrong('I send one and delete it after', 'Once it is sent it is out of your hands; deleting does not bring it back.'),
      ]),
      q('Who is the grown-up to go to when someone online upsets you?', [
        right('Any grown-up you trust who listens to you', 'Right! A parent, a teacher, an aunt: someone grown-up you trust.'),
        wrong('Anyone who talks to me online', 'The person online is the problem, not the answer.'),
        wrong('A friend my own age', 'A friend can help, but a grown-up has to act on it.'),
      ]),
      q('You are scared to tell a grown-up in case they get upset?', [
        right('I tell them anyway, my safety comes first', 'Right! Someone who loves you is glad you told them.'),
        wrong('I stay quiet until it passes', 'Staying quiet lets the problem grow.'),
        wrong('I wait until I am older and handle it alone', 'You do not have to wait. A grown-up is with you now.'),
      ]),
    ],
  },
  {
    id: 'images',
    name: 'Image Factory',
    topic: 'Fake photos, fake video and AI',
    emoji: '🖼️',
    color: '#b98cff',
    accent: '#ff9ecb',
    ground: '#c9b6f2',
    blurb: 'Photos and videos that look real but are not. Learn the question to ask before you believe or share.',
    x: 55, z: 18, top: 3, r: 11,
    summary: 'Fake images and video: AI can make a photo, or a video of someone saying something that never happened. The picture is not the proof; the source is. Ask who published it, where the original story is, and why it is rushing you.',
    decisions: [
      d('images-1', 'A photo that looks off', 'A photo of a famous presenter saying something strange, captioned: "See for yourself, nobody will show this on TV."', 'What do you do?', [
        right('I get suspicious and look for the story at a source I trust', 'Right! A real story appears in more than one place, not in a single photo.'),
        wrong('I forward it to my friends fast', 'That spreads something that may be fake and makes others believe it.'),
        wrong('I believe it, photos do not lie', 'A photo is the easiest thing to edit or to generate from scratch with AI.'),
      ], 'The picture is not the proof; the source is.'),
      d('images-2', 'A video with a strange voice', 'A video of your teacher saying something odd about the exam, and the voice sounds exactly like them.', 'What do you do?', [
        right('I ask the teacher or the school before I share it', 'Right! Fake video is easy now, and asking directly settles it in a minute.'),
        wrong('I share it so everyone knows', 'If it is fake, you are the one spreading a lie about someone.'),
        wrong('I reply and insult whoever made it', 'Answering with more words grows it. Check first, then report.'),
      ], 'Video gets faked too; check before you share.'),
      d('images-3', 'Your friend photo edited', 'Someone in class edited a photo of your friend to make people laugh, and sent it to you.', 'What do you do?', [
        right('I do not forward it, I tell my friend and stand with them', 'Right! Standing with your friend matters more than a laugh, and a grown-up should know if it grows.'),
        wrong('I laugh and send it to my other friends', 'Every share makes you part of the harm, and the photo stays online.'),
        wrong('I stay quiet, I did not make it', 'Staying quiet leaves your friend alone when you could stop it.'),
      ], 'Sharing makes you part of the harm.'),
      d('images-4', 'A game wants a photo of your face', 'A new game says: "Send a photo of your face to verify, so you can unlock every level."', 'What do you do?', [
        right('I send nothing, leave the game and tell a grown-up', 'Right! Your face is personal data, and it is not the price of a game.'),
        wrong('I send my face so I can play', 'A face photo can be used to impersonate you, and you cannot take it back.'),
        wrong('I send a grown-up ID photo instead', 'That is someone else data leaving without their permission.'),
      ], 'Your face and your details are not the price of a game.'),
    ],
    bonus: q('A video going round says your school closes tomorrow, and there is nothing on the school site. What do you do?', [
      right('I wait for the school or a grown-up to confirm before I tell anyone', 'Right! A story missing from the official source is a sign the video is not real.'),
      wrong('I tell all my friends right away', 'That spreads something unconfirmed, and panic travels faster than the correction.'),
      wrong('I make a video answering it', 'Answering with another video grows it. Ask the school.'),
    ]),
    quiz: [
      q('Fastest way to check whether a famous photo is real?', [
        right('Look for the story at another source I trust', 'Right! If it is real it appears in more than one place.'),
        wrong('Check how many shares it has', 'Lots of shares prove nothing, and often cause the spread.'),
        wrong('Check whether the photo is sharp', 'Fake photos are often very sharp too.'),
      ]),
      q('What is a video that looks real but says something that never happened called?', [
        right('A fake video made with AI', 'Right! A deepfake uses a real person voice and face.'),
        wrong('An old video', 'An old video is real, just old. A fake is made now.'),
        wrong('A blurry video', 'Sharpness is irrelevant; a fake can be sharper than the real thing.'),
      ]),
      q('A photo of your friend was edited to make people laugh. Best move?', [
        right('I do not forward it and I stand with my friend', 'Right! And if it grows, a grown-up needs to know.'),
        wrong('I laugh and send it to my other friends', 'Every share adds harm and makes you part of it.'),
        wrong('I delete it from my phone and say nothing', 'Deleting it on your phone does not stop it spreading.'),
      ]),
      q('An app asks for a photo of your face "to verify" so you can play. What do you do?', [
        right('I do not send it, and I leave the app', 'Right! You can report it too.'),
        wrong('I send it so I can play', 'Your face is personal data, and a game is not worth it.'),
        wrong('I send a small, unclear photo', 'Any photo of your face can be used.'),
      ]),
      q('Why are fake images dangerous?', [
        right('They make people believe things that are not true', 'Right! And belief travels faster than the correction.'),
        wrong('Because they look ugly', 'Looks are not the danger; belief is.'),
        wrong('Because the files are large', 'Size is not the problem.'),
      ]),
    ],
  },
  {
    id: 'screentime',
    name: 'Screen Time',
    topic: 'Sleep and screen time',
    emoji: '⏰',
    color: '#7ec8ff',
    accent: '#ffd479',
    ground: '#b6d9f2',
    blurb: 'Screens can eat your whole day. Learn to set your own time and sleep early without a fight.',
    x: -55, z: 18, top: 3, r: 11,
    summary: 'Screen time and sleep: a screen is not the enemy, but if you let it set your day, sleep, homework and school all slip. The rule: a set time, a timer that ends it, and the phone outside your room at night.',
    decisions: [
      d('screentime-1', 'One more episode', 'It is 11pm, the show has one episode left, and it says "next episode is even better". You have school tomorrow.', 'What do you do?', [
        right('I stop the show and set my bedtime', 'Right! The next episode waits for you tomorrow. Lost sleep does not come back.'),
        wrong('One more, then I sleep', 'One more becomes three, and the morning is rough.'),
        wrong('I finish the whole season', 'That is not you choosing; that is the screen choosing for you.'),
      ], 'The next episode waits for you tomorrow; sleep does not.'),
      d('screentime-2', 'Homework or the game', 'You are back from school, homework is waiting, and the game is open in front of you.', 'What do you do?', [
        right('I finish homework first, then play for a set time', 'Right! Homework goes faster when nothing is waiting for you.'),
        wrong('I play a bit first, homework after', '"A bit" turns into an hour, and homework gets done tired.'),
        wrong('I do both at the same time', 'Both take longer and come out worse.'),
      ], 'Homework first, then play for a set time.'),
      d('screentime-3', 'A grown-up says stop', 'A grown-up at home says put the phone down now, and you are right in the middle of something you love.', 'What do you do?', [
        right('I stop, say I was mid-thing, and agree a time with them', 'Right! Calm words get you more than sulking does.'),
        wrong('I get upset and shut my door', 'Being upset does not buy extra time; it just makes the day bad for everyone.'),
        wrong('I keep going and say "one minute" every time', '"One minute" repeats, and calm words get there faster.'),
      ], 'Agree a time instead of sulking.'),
      d('screentime-4', 'Morning before school', 'You woke up late, school is fifteen minutes away, and your hand already reached for the phone.', 'What do you do?', [
        right('I get ready first and leave the phone until I go out', 'Right! Morning is for getting ready, not for the screen.'),
        wrong('I open the phone for "a minute" while I get ready', 'A minute becomes ten, and you are late for school.'),
        wrong('I ask a grown-up to drive me late', 'That turns your delay into someone else problem.'),
      ], 'Morning is for getting ready, not for the screen.'),
    ],
    bonus: q('You slept late because of the phone and could not get up. Best fix for next time?', [
      right('Leave the phone outside my room and set a fixed bedtime', 'Right! Phone away makes sleep easier, and a fixed time makes the morning easier.'),
      wrong('Drink coffee in the morning to wake up', 'Coffee does not replace sleep, and it can make tonight harder.'),
      wrong('Sleep during class to catch up', 'That makes it worse; the fix is at night, not in class.'),
    ]),
    quiz: [
      q('About how much sleep do you need at your age?', [
        right('8 to 10 hours', 'Right! That is what keeps focus and mood steady.'),
        wrong('4 or 5 hours is enough', 'That is far too little, and school shows it.'),
        wrong('12 hours every day', 'That is a lot; the body likes a steady routine.'),
      ]),
      q('What does the phone do right before bed?', [
        right('It makes falling asleep harder', 'Right! Light and stimulation keep your brain awake.'),
        wrong('It makes you fall asleep faster', 'The opposite happens.'),
        wrong('It has no effect at all', 'When you measure it, the difference shows.'),
      ]),
      q('Best way to manage screen time?', [
        right('A set time with a timer that ends it', 'Right! The timer takes the decision off you.'),
        wrong('Stay on until I get bored', 'Boredom is not a plan, and it eats the day.'),
        wrong('Delete every app', 'That is hard to keep up; managing beats banning.'),
      ]),
      q('A grown-up says stop while you are mid-something you love. Best move?', [
        right('I stop and agree a time with them', 'Right! Agreeing makes next time easier.'),
        wrong('I get upset and shut the door', 'Being upset makes the day bad and buys no time.'),
        wrong('I keep going and say one minute', '"One minute" repeats and lowers trust.'),
      ]),
      q('Best thing to do instead of the screen when you feel bored?', [
        right('Move, play outside or read', 'Right! Your body and your head both get a break from the screen.'),
        wrong('Scroll until I get bored of it', 'Same thing, only longer.'),
        wrong('Sleep because I am bored', 'Bored is not tired, and daytime sleep wrecks night sleep.'),
      ]),
    ],
  },
]

export const BOSS: Boss = {
  name: 'Haku',
  title: 'King of digital traps',
  intro: 'I am Haku! I will make every NEXO island tap my links!',
  taunt: 'You will never tell me apart from the real thing!',
  finale: 'Done! My fake messages are gone and the NEXO islands are safe. You are a real hero, NEXO hero!',
  letters: [
    { text: 'Win 1000 gems now!', fake: true },
    { text: 'Your account closes in one hour!', fake: true },
    { text: 'A free gift from your friend!', fake: true },
    { text: 'Tap here to become famous!', fake: true },
    { text: 'Free verification code, just send your details', fake: true },
    { text: 'Last chance! Tap fast', fake: true },
    { text: 'The game update is in Settings', fake: false },
    { text: 'Class meeting tomorrow at 5', fake: false },
    { text: 'Welcome back, hero!', fake: false },
    { text: 'Your progress was saved', fake: false },
  ],
  quiz: [
    q('Haku sends you "Tap fast before the offer ends". What do you do?', [
      right('Wait, think and ask', 'Right! Rushing you is the first danger sign.'),
      wrong('Tap fast', 'That is exactly what he wants.'),
      wrong('Forward it to everyone', 'That spreads the trap.'),
    ]),
    q('What protects your account most, even if the password leaks?', [
      right('Two-step verification', 'Right! The second step protects the account.'),
      wrong('A short password', 'That is the weakest protection.'),
      wrong('A strange username', 'That is not protection.'),
    ]),
    q('Someone asks for your personal details for a "prize". What do you do?', [
      right('Refuse and report it', 'Right! No prize is worth your privacy.'),
      wrong('Send the details', 'That is a classic trap.'),
      wrong('Send only some of them', 'Even a little is risky.'),
    ]),
  ],
}

export const CHALLENGE: ChallengeMessage[] = [
  { text: 'Win 1000 gems now!', fake: true },
  { text: 'Class meeting tomorrow at 5', fake: false },
  { text: 'Your account closes in one hour!', fake: true },
  { text: 'Your progress was saved', fake: false },
  { text: 'Send the verification code so we can restore your account', fake: true },
  { text: 'Football at the pitch after school', fake: false },
  { text: 'Tap here to become famous', fake: true },
  { text: 'Message from dad: I will be a bit late for dinner', fake: false },
  { text: 'A free prize from your friend, tap fast', fake: true },
  { text: 'The game update is in Settings', fake: false },
  { text: "We need your parent's details through this link", fake: true },
  { text: 'Rafiq: remember the rule — wait, think, ask', fake: false },
]

export const BADGES: Badge[] = [
  { id: 'first-phish', name: 'Hawk Eye', desc: 'Spotted your first phishing message', emoji: '🦅' },
  { id: 'streak-5', name: 'Fire Streak', desc: '5 correct answers in a row', emoji: '🔥' },
  { id: 'mail-champ', name: 'Bay Guardian', desc: 'Finished Mail Bay', emoji: '✉️' },
  { id: 'locks-champ', name: 'Castle Lord', desc: 'Finished Password Castle', emoji: '🔐' },
  { id: 'privacy-champ', name: 'Oasis Keeper', desc: 'Finished Secret Oasis', emoji: '🌸' },
  { id: 'friends-champ', name: 'Kind Heart', desc: 'Finished Kindness Square', emoji: '🤝' },
  { id: 'lab-champ', name: 'Workshop Teacher', desc: 'Finished Update Workshop', emoji: '🧪' },
  { id: 'strangers-champ', name: 'Garden Guardian', desc: 'Finished New Friends Garden', emoji: '🌱' },
  { id: 'images-champ', name: 'Fake Spotter', desc: 'Finished the Image Factory', emoji: '🖼️' },
  { id: 'screentime-champ', name: 'Sleep Hero', desc: 'Finished Screen Time', emoji: '⏰' },
  { id: 'challenge-ace', name: 'Trap Hunter', desc: "Scored 10 of 12 in Haku's challenge", emoji: '🕵️' },
  { id: 'boss', name: 'NEXO Hero', desc: 'Defeated Haku', emoji: '🏆' },
]

export const GUIDE_TIPS: string[] = [
  'The game is for teaching, not scaring: praise the attempt even when the answer is wrong.',
  'The golden rule "wait, think, ask" fits every digital situation.',
  'Remind children to tell an adult they trust if anything feels wrong.',
]

/** Rafiq's idle tips on the HUD. */
export const OWL_TIPS: string[] = [
  'Owl tip: any message that says "hurry!" can wait a little.',
  'Secret fact: real banks and real games never ask for your password in a message.',
  'A strong password is like a good sandwich: long, made of many things, and nobody takes it from you.',
  'Not sure about a message? Open the official site yourself instead of tapping the link.',
  'Three golden letters are hidden around every island... keep an eye out!',
  'Fall off an island? Do not worry, the flying shield catches you and puts you back.',
  'The word "phishing" comes from fishing: the scammer throws bait and waits for a bite.',
  'Kind words online work exactly like kind words in person.',
]

/** Suggested secret nicknames on the hero screen. */
export const NICKS: string[] = ['NEXO Falcon', 'Safety Star', 'Thunder Shield', 'Guardian Moon', 'Code Eagle', 'Net Knight', 'Clever Owl', 'Cautious Comet', 'Brave Bolt', 'Safety Ray']

/** World names and one-line descriptions. */
export const THEME_NAMES: ThemeNames = {
  story: { name: 'Story World', desc: 'Warm sunset islands, calm and friendly' },
  ocean: { name: 'Calm Sea', desc: 'Islands on a quiet blue sea, with sand, coral and soft colors and nothing that flashes' },
  robots: { name: 'Robot Factory', desc: 'A tidy, friendly robot workshop with shiny metal and calm lights' },
  neon: { name: 'Neon City', desc: 'A glowing digital city at night, loud and electric' },
  paper: { name: 'Egyptian Paper Sky', desc: 'Paper and cardboard islands with Egyptian patterns' },
}
